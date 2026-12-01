// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {LongproofRegistry} from "../src/LongproofRegistry.sol";

/// Stand-in for QoreChain's pqcVerify precompile on Foundry's local EVM.
/// It accepts exactly the (pubkey, sig, message) triples the test allows, so
/// a test passes only if the contract builds byte-identical messages to the
/// off-chain code that produced the real ML-DSA-87 signatures in vectors.json.
contract MockPqcVerify {
    mapping(bytes32 => bool) public ok;

    function allow(bytes memory pk, bytes memory sig, bytes memory message) external {
        ok[keccak256(abi.encode(pk, sig, message))] = true;
    }

    function pqcVerify(bytes memory pk, bytes memory sig, bytes memory message) external view returns (bool) {
        return ok[keccak256(abi.encode(pk, sig, message))];
    }
}

contract LongproofRegistryTest is Test {
    address constant PRECOMPILE = 0x0000000000000000000000000000000000000a01;
    LongproofRegistry reg;
    MockPqcVerify mock;
    address steward = address(0x5157);

    bytes pk;
    bytes32 enclaveId;
    bytes32 quoteHash;
    bytes32 measurement;
    bytes32 digest;
    bytes anchorMsg;
    bytes anchorSig;
    bytes popMsg;
    bytes popSig;

    function setUp() public {
        string memory j = vm.readFile(string.concat(vm.projectRoot(), "/test/vectors.json"));
        pk = vm.parseJsonBytes(j, ".pqPubkey");
        enclaveId = vm.parseJsonBytes32(j, ".enclaveId");
        quoteHash = vm.parseJsonBytes32(j, ".quoteHash");
        measurement = vm.parseJsonBytes32(j, ".measurement");
        digest = vm.parseJsonBytes32(j, ".digest");
        anchorMsg = vm.parseJsonBytes(j, ".anchorMsg");
        anchorSig = vm.parseJsonBytes(j, ".anchorSig");
        popMsg = vm.parseJsonBytes(j, ".popMsg");
        popSig = vm.parseJsonBytes(j, ".popSig");

        vm.etch(PRECOMPILE, address(new MockPqcVerify()).code);
        mock = MockPqcVerify(PRECOMPILE);
        mock.allow(pk, anchorSig, anchorMsg);
        mock.allow(pk, popSig, popMsg);

        reg = new LongproofRegistry(steward);
        vm.warp(1_764_000_000);
    }

    function test_vectorsMatchOffChainLayout() public view {
        assertEq(pk.length, 2592);
        assertEq(anchorSig.length, 4627);
        assertEq(keccak256(pk), enclaveId);
        assertEq(reg.anchorMessage(enclaveId, digest), anchorMsg);
        assertEq(reg.popMessage(enclaveId, quoteHash, measurement), popMsg);
    }

    function test_enrolAndAnchor() public {
        bytes32 id = reg.enrol(pk, quoteHash, measurement, popSig);
        assertEq(id, enclaveId);
        assertEq(reg.enrolledAt(id), 1_764_000_000);
        vm.warp(1_764_000_060);
        reg.anchor(pk, digest, anchorSig);
        assertEq(reg.anchoredAt(digest), 1_764_000_060);
        assertEq(reg.receiptCount(), 1);
    }

    function test_enrolRejectsBadProofOfPossession() public {
        vm.expectRevert(LongproofRegistry.BadProofOfPossession.selector);
        reg.enrol(pk, quoteHash, keccak256("other code"), popSig);
    }

    function test_enrolRejectsWrongKeyLength() public {
        vm.expectRevert(LongproofRegistry.BadKeyLength.selector);
        reg.enrol(hex"01", quoteHash, measurement, popSig);
    }

    function test_noDoubleEnrol() public {
        reg.enrol(pk, quoteHash, measurement, popSig);
        vm.expectRevert(LongproofRegistry.AlreadyEnrolled.selector);
        reg.enrol(pk, quoteHash, measurement, popSig);
    }

    function test_anchorNeedsEnrolment() public {
        vm.expectRevert(LongproofRegistry.NotEnrolled.selector);
        reg.anchor(pk, digest, anchorSig);
    }

    function test_anchorRejectsForgedDigest() public {
        reg.enrol(pk, quoteHash, measurement, popSig);
        vm.expectRevert(LongproofRegistry.BadPqcSignature.selector);
        reg.anchor(pk, keccak256("payout 5000"), anchorSig);
    }

    function test_noDoubleAnchor() public {
        reg.enrol(pk, quoteHash, measurement, popSig);
        reg.anchor(pk, digest, anchorSig);
        vm.expectRevert(LongproofRegistry.AlreadyAnchored.selector);
        reg.anchor(pk, digest, anchorSig);
    }

    function test_onlyStewardDeclaresQDay() public {
        vm.expectRevert(LongproofRegistry.NotSteward.selector);
        reg.declareQDay();
        vm.prank(steward);
        reg.declareQDay();
        assertEq(reg.qdayAt(), 1_764_000_000);
        vm.prank(steward);
        vm.expectRevert(LongproofRegistry.QDayAlreadyDeclared.selector);
        reg.declareQDay();
    }

    function test_qdayClosesEnrolmentButEnrolledEnclavesKeepWorking() public {
        reg.enrol(pk, quoteHash, measurement, popSig);
        vm.warp(1_764_000_100);
        vm.prank(steward);
        reg.declareQDay();
        // Anchoring with ML-DSA still works after Q-Day...
        reg.anchor(pk, digest, anchorSig);
        assertGt(reg.anchoredAt(digest), 0);
    }

    function test_qdayBlocksNewEnrolment() public {
        vm.prank(steward);
        reg.declareQDay();
        vm.expectRevert(LongproofRegistry.EnrolmentClosed.selector);
        reg.enrol(pk, quoteHash, measurement, popSig);
    }
}
