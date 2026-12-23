import Foundation
import MLX
import MLXLMCommon
import MLXLLM

/// On-device LLM provider backed by MLX. Conforms to `InferenceProvider`
/// so the engine can swap it for Core ML or Remote at runtime.
///
/// Streams tokens as they're produced — the chat surface paints them
/// the moment they arrive. That's what makes BA6 feel native rather
/// than "loading…".
public actor MLXProvider: InferenceProvider {
    public nonisolated let capabilities: ProviderCapabilities = [
        .textGeneration, .vision, .runsOffline
    ]

    public private(set) var state: ProviderState = .idle
    public private(set) var current: BA6Model?
    private var container: ModelContainer?

    public init() {}

    public func warmup() async {
        guard state == .idle else { return }
        #if targetEnvironment(simulator)
        // Any MLX device init, including Device.cpu, abort()s on this
        // Simulator build of mlx-swift 0.29.1. Skip local load so the UI
        // can still launch; on-device inference needs a physical iPhone.
        state = .failed("On-device MLX is unavailable in the iOS Simulator.")
        return
        #else
        try? await load(.default)
        #endif
    }

    public func load(_ model: BA6Model) async throws {
        if current == model, container != nil { return }
        #if targetEnvironment(simulator)
        state = .failed("On-device MLX is unavailable in the iOS Simulator.")
        throw EngineError.simulatorUnsupported
        #else
        state = .loading(progress: 0)
        MLX.GPU.set(cacheLimit: 20 * 1024 * 1024)

        do {
            let factory = LLMModelFactory.shared
            let container = try await factory.loadContainer(
                configuration: model.configuration
            ) { [weak self] progress in
                Task { await self?.updateProgress(progress.fractionCompleted) }
            }
            self.container = container
            self.current = model
            self.state = .ready
        } catch {
            self.container = nil
            self.current = nil
            self.state = .failed(error.localizedDescription)
            throw error
        }
        #endif
    }

    private func updateProgress(_ fraction: Double) {
        if case .loading = state { state = .loading(progress: fraction) }
    }

    // MARK: - Streaming

    public func stream(_ request: InferenceRequest) -> AsyncThrowingStream<String, Error> {
        let container = self.container
        let parameters = GenerateParameters(
            temperature: request.temperature,
            topP: request.topP
        )
        let maxTokens = request.maxTokens
        let messages = PromptEngine.buildMessages(request)

        return AsyncThrowingStream { continuation in
            let task = Task {
                do {
                    if container == nil {
                        try await self.load(.default)
                    }
                    guard let container = self.container else { throw EngineError.notLoaded }
                    let userInput = UserInput(messages: messages.map { $0 as [String: Any] })

                    _ = try await container.perform { context in
                        let lmInput = try await context.processor.prepare(input: userInput)
                        let iterator = try TokenIterator(
                            input: lmInput,
                            model: context.model,
                            parameters: parameters
                        )
                        var produced = 0
                        var detokenizer = NaiveStreamingDetokenizer(tokenizer: context.tokenizer)

                        for token in iterator {
                            if Task.isCancelled { break }
                            if token == context.tokenizer.eosTokenId { break }

                            detokenizer.append(token: token)
                            if let piece = detokenizer.next() {
                                continuation.yield(piece)
                            }
                            produced += 1
                            if produced >= maxTokens { break }
                        }
                        // mlx-swift-examples 2.29.1 has no finalize(); next()
                        // already emits completed pieces as tokens arrive.
                        return ()
                    }
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: error)
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    enum EngineError: LocalizedError {
        case notLoaded
        case simulatorUnsupported
        var errorDescription: String? {
            switch self {
            case .notLoaded: "Local model has not been loaded yet."
            case .simulatorUnsupported: "On-device MLX is unavailable in the iOS Simulator. Run on a physical iPhone."
            }
        }
    }
}
