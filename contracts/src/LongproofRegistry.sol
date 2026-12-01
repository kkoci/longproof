// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

/// QoreChain's ML-DSA verifier precompile (see Build Before Q-Day, Workshop 2).
interface IPqcVerify {
    function pqcVerify(bytes memory pubkey, bytes memory sig, bytes memory message) external view returns (bool);
}

/// @title LongproofRegistry
/// @notice Enrols TEE agents by their ML-DSA-87 key and anchors their decision
///         receipts. Every acceptance is checked by QoreChain's post-quantum
///         verifier, so a receipt's validity never rests on ECDSA.
///
///         The one classical step is enrolment: the enclave's TDX quote (an
///         ECDSA-signed document) is what makes its key worth trusting. So
///         enrolment closes at Q-Day. Keys enrolled before it keep working
///         after it; nobody can enrol a forged enclave once quotes are forgeable.
///
///         Message layouts are mirrored in core/src/protocol.ts and pinned by
///         test/vectors.json.
contract LongproofRegistry {
    IPqcVerify public constant PQC_VERIFY = IPqcVerify(0x0000000000000000000000000000000000000a01);
    bytes32 public constant RECEIPT_TAG = keccak256("LONGPROOF_RECEIPT_V1");
    bytes32 public constant POP_TAG = keccak256("LONGPROOF_POP_V1");
    uint256 public constant PK_LEN = 2592; // ML-DSA-87 public key

    /// Who may declare Q-Day. Its only power is to close enrolment.
    address public immutable steward;
    /// 0 until Q-Day is declared.
    uint64 public qdayAt;

    struct Enclave {
        uint64 enrolledAt;
        bytes32 quoteHash;
        bytes32 measurement;
    }

    struct Anchor {
        uint64 at;
        bytes32 enclaveId;
    }

    mapping(bytes32 enclaveId => Enclave) public enclaves;
    mapping(bytes32 digest => Anchor) public anchors;
    uint256 public enclaveCount;
    uint256 public receiptCount;

    event Enrolled(bytes32 indexed enclaveId, bytes32 quoteHash, bytes32 measurement, bytes pqPubkey);
    event Anchored(bytes32 indexed enclaveId, bytes32 indexed digest, uint64 at);
    event QDayDeclared(uint64 at);

    error EnrolmentClosed();
    error BadKeyLength();
    error AlreadyEnrolled();
    error BadProofOfPossession();
    error NotEnrolled();
    error AlreadyAnchored();
    error BadPqcSignature();
    error NotSteward();
    error QDayAlreadyDeclared();

    constructor(address steward_) {
        steward = steward_;
    }

    /// @notice Register an enclave's ML-DSA-87 key. Anyone may submit it; the
    ///         key must sign POP_TAG || id || quoteHash || measurement.
    ///         The full key is emitted (not stored) to keep enrolment cheap.
    function enrol(bytes calldata pqPubkey, bytes32 quoteHash, bytes32 measurement, bytes calldata popSig)
        external
        returns (bytes32 id)
    {
        if (qdayAt != 0) revert EnrolmentClosed();
        if (pqPubkey.length != PK_LEN) revert BadKeyLength();
        id = keccak256(pqPubkey);
        if (enclaves[id].enrolledAt != 0) revert AlreadyEnrolled();
        if (!PQC_VERIFY.pqcVerify(pqPubkey, popSig, popMessage(id, quoteHash, measurement))) {
            revert BadProofOfPossession();
        }
        enclaves[id] = Enclave(uint64(block.timestamp), quoteHash, measurement);
        unchecked {
            ++enclaveCount;
        }
        emit Enrolled(id, quoteHash, measurement, pqPubkey);
    }

    /// @notice Anchor a receipt digest. Anyone may submit; only a valid ML-DSA-87
    ///         signature from an enrolled enclave is accepted. Works after Q-Day.
    function anchor(bytes calldata pqPubkey, bytes32 digest, bytes calldata sig) external {
        bytes32 id = keccak256(pqPubkey);
        if (enclaves[id].enrolledAt == 0) revert NotEnrolled();
        if (anchors[digest].at != 0) revert AlreadyAnchored();
        if (!PQC_VERIFY.pqcVerify(pqPubkey, sig, anchorMessage(id, digest))) revert BadPqcSignature();
        uint64 t = uint64(block.timestamp);
        anchors[digest] = Anchor(t, id);
        unchecked {
            ++receiptCount;
        }
        emit Anchored(id, digest, t);
    }

    /// @notice From now on classical signatures (and so TDX quotes) are assumed
    ///         forgeable. Closes enrolment for good. Existing enclaves keep working.
    function declareQDay() external {
        if (msg.sender != steward) revert NotSteward();
        if (qdayAt != 0) revert QDayAlreadyDeclared();
        qdayAt = uint64(block.timestamp);
        emit QDayDeclared(qdayAt);
    }

    function enrolledAt(bytes32 id) external view returns (uint64) {
        return enclaves[id].enrolledAt;
    }

    function anchoredAt(bytes32 digest) external view returns (uint64) {
        return anchors[digest].at;
    }

    /// 96 bytes: RECEIPT_TAG || enclaveId || digest.
    function anchorMessage(bytes32 id, bytes32 digest) public pure returns (bytes memory) {
        return abi.encodePacked(RECEIPT_TAG, id, digest);
    }

    /// 128 bytes: POP_TAG || enclaveId || quoteHash || measurement.
    function popMessage(bytes32 id, bytes32 quoteHash, bytes32 measurement) public pure returns (bytes memory) {
        return abi.encodePacked(POP_TAG, id, quoteHash, measurement);
    }
}
