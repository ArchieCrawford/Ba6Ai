import Foundation
import CryptoKit
import Security

/// Device-bound identity built on the Secure Enclave.
///
/// - The private key never leaves the Secure Enclave — it can't be read,
///   exported, or backed up. All signing happens on-chip.
/// - The public key *is* the user's stable identifier ("device pubkey").
///   Derive a short fingerprint with `DeviceIdentity.fingerprint`.
/// - A key-hash tag is persisted in the keychain so we can reload the same
///   key on next launch.
///
/// If a device doesn't support the Secure Enclave (simulator on Intel,
/// some older iPads), we fall back to a software P256 key stored in the
/// keychain. That fallback is flagged on `DeviceIdentity.isHardwareBacked`.
struct DeviceIdentity: Sendable {
    /// Stable keychain tag — one key per app install.
    static let keychainTag = "ai.ba6.identity.p256"

    let publicKey: P256.Signing.PublicKey
    let isHardwareBacked: Bool
    private let signer: Signer

    func sign(_ data: Data) throws -> Data {
        try signer.sign(data)
    }

    /// Short, copy-friendly identifier derived from the public key.
    var fingerprint: String {
        let hash = SHA256.hash(data: publicKey.rawRepresentation)
        return hash.prefix(8)
            .map { String(format: "%02x", $0) }
            .joined()
    }

    var publicKeyBase64: String {
        publicKey.rawRepresentation.base64EncodedString()
    }

    // MARK: - Loading

    static func loadOrCreate() throws -> DeviceIdentity {
        if let existing = try load() { return existing }
        return try create()
    }

    private static func load() throws -> DeviceIdentity? {
        guard let blob = try readKeychainBlob() else { return nil }
        return try identity(from: blob)
    }

    private static func create() throws -> DeviceIdentity {
        if SecureEnclave.isAvailable {
            let key = try SecureEnclave.P256.Signing.PrivateKey(
                accessControl: try accessControl()
            )
            try persist(blob: encode(hardware: true, payload: key.dataRepresentation))
            return DeviceIdentity(
                publicKey: key.publicKey,
                isHardwareBacked: true,
                signer: .secureEnclave(key)
            )
        } else {
            let key = P256.Signing.PrivateKey()
            try persist(blob: encode(hardware: false, payload: key.rawRepresentation))
            return DeviceIdentity(
                publicKey: key.publicKey,
                isHardwareBacked: false,
                signer: .software(key)
            )
        }
    }

    private static func accessControl() throws -> SecAccessControl {
        var error: Unmanaged<CFError>?
        guard let ac = SecAccessControlCreateWithFlags(
            nil,
            kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
            [.privateKeyUsage],
            &error
        ) else {
            throw IdentityError.accessControl(error?.takeRetainedValue())
        }
        return ac
    }

    /// Keychain blob: 1-byte header (`1` = Secure Enclave, `0` = software)
    /// followed by CryptoKit's opaque key bytes. Secure Enclave keys cannot
    /// be exported with `SecKeyCopyExternalRepresentation`, so we persist
    /// `dataRepresentation` as a generic password instead of a key ref.
    private static func encode(hardware: Bool, payload: Data) -> Data {
        var blob = Data([hardware ? 1 : 0])
        blob.append(payload)
        return blob
    }

    private static func identity(from blob: Data) throws -> DeviceIdentity {
        guard blob.count > 1 else { throw IdentityError.exportFailed(nil) }
        let hardware = blob[blob.startIndex] == 1
        let payload = blob.dropFirst()
        if hardware {
            let key = try SecureEnclave.P256.Signing.PrivateKey(dataRepresentation: payload)
            return DeviceIdentity(
                publicKey: key.publicKey,
                isHardwareBacked: true,
                signer: .secureEnclave(key)
            )
        }
        let key = try P256.Signing.PrivateKey(rawRepresentation: payload)
        return DeviceIdentity(
            publicKey: key.publicKey,
            isHardwareBacked: false,
            signer: .software(key)
        )
    }

    private static func persist(blob: Data) throws {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: keychainTag,
            kSecAttrAccount as String: "p256"
        ]
        SecItemDelete(query as CFDictionary)
        var add = query
        add[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        add[kSecValueData as String] = blob
        let status = SecItemAdd(add as CFDictionary, nil)
        guard status == errSecSuccess else { throw IdentityError.keychain(status) }
    }

    private static func readKeychainBlob() throws -> Data? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: keychainTag,
            kSecAttrAccount as String: "p256",
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess else { throw IdentityError.keychain(status) }
        return item as? Data
    }

    // MARK: - Signer

    private enum Signer: Sendable {
        case secureEnclave(SecureEnclave.P256.Signing.PrivateKey)
        case software(P256.Signing.PrivateKey)

        func sign(_ data: Data) throws -> Data {
            switch self {
            case .secureEnclave(let key):
                return try key.signature(for: data).rawRepresentation
            case .software(let key):
                return try key.signature(for: data).rawRepresentation
            }
        }
    }

    enum IdentityError: LocalizedError {
        case keychain(OSStatus)
        case accessControl(CFError?)
        case exportFailed(CFError?)

        var errorDescription: String? {
            switch self {
            case .keychain(let status): "Keychain error (\(status))."
            case .accessControl: "Failed to create Secure Enclave access control."
            case .exportFailed: "Failed to export stored identity key."
            }
        }
    }
}
