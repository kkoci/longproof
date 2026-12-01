// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {LongproofRegistry} from "../src/LongproofRegistry.sol";

/// Deploys LongproofRegistry with the deployer as steward. The sender needs a
/// registered ML-DSA-87 key and a live EVM window first: `npm run window open`.
contract Deploy is Script {
    function run() external returns (LongproofRegistry reg) {
        uint256 key = vm.envUint("PRIVATE_KEY");
        vm.startBroadcast(key);
        reg = new LongproofRegistry(vm.addr(key));
        vm.stopBroadcast();
        console.log("LongproofRegistry deployed at", address(reg));
    }
}
