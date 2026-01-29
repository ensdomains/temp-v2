// SPDX-License-Identifier: MIT
pragma solidity >=0.8.13;

import {CCIPReader} from "@ens/contracts/ccipRead/CCIPReader.sol";
import {IGatewayProvider} from "@ens/contracts/ccipRead/IGatewayProvider.sol";
import {ICompositeResolver} from "@ens/contracts/resolvers/profiles/ICompositeResolver.sol";
import {IExtendedResolver} from "@ens/contracts/resolvers/profiles/IExtendedResolver.sol";
import {ResolverFeatures} from "@ens/contracts/resolvers/ResolverFeatures.sol";
import {RegistryUtils} from "@ens/contracts/universalResolver/RegistryUtils.sol";
import {ResolverCaller} from "@ens/contracts/universalResolver/ResolverCaller.sol";
import {IERC7996} from "@ens/contracts/utils/IERC7996.sol";
import {NameCoder} from "@ens/contracts/utils/NameCoder.sol";
import {INameWrapper} from "@ens/contracts/wrapper/INameWrapper.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ERC165} from "@openzeppelin/contracts/utils/introspection/ERC165.sol";

/// @notice Resolver that performs fallback resolution to ENSv1.
///
/// * ENSv2 resolutions do not reach this resolver unless set directly or there were no resolvers.
/// * "eth' is handled by `ethResolver`.
///
/// 1. If ENSv1 registration is active (unmigrated), resolve using ENSv1 Registry.
/// 2. Otherwise, reverts `UnreachableName`.
///
contract ETHTLDResolver is ICompositeResolver, IERC7996, ResolverCaller, Ownable, ERC165 {
    ////////////////////////////////////////////////////////////////////////
    // Constants
    ////////////////////////////////////////////////////////////////////////

    INameWrapper public immutable NAME_WRAPPER;

    /// @notice Shared batch gateway provider.
    IGatewayProvider public immutable BATCH_GATEWAY_PROVIDER;

    ////////////////////////////////////////////////////////////////////////
    // Storage
    ////////////////////////////////////////////////////////////////////////

    /// @notice The resolver for "eth".
    address public ethResolver;

    ////////////////////////////////////////////////////////////////////////
    // Errors
    ////////////////////////////////////////////////////////////////////////

    /// @notice The resolver profile cannot be answered.
    /// @dev Error selector: `0x7b1c461b`
    error UnsupportedResolverProfile(bytes4 selector);

    ////////////////////////////////////////////////////////////////////////
    // Initialization
    ////////////////////////////////////////////////////////////////////////

    constructor(
        INameWrapper nameWrapper,
        IGatewayProvider batchGatewayProvider,
        address ethResolver_
    ) Ownable(msg.sender) CCIPReader(DEFAULT_UNSAFE_CALL_GAS) {
        NAME_WRAPPER = nameWrapper;
        BATCH_GATEWAY_PROVIDER = batchGatewayProvider;
        ethResolver = ethResolver_;
    }

    /// @inheritdoc ERC165
    function supportsInterface(
        bytes4 interfaceId
    ) public view virtual override(ERC165) returns (bool) {
        return
            type(IExtendedResolver).interfaceId == interfaceId ||
            type(ICompositeResolver).interfaceId == interfaceId ||
            type(IERC7996).interfaceId == interfaceId ||
            super.supportsInterface(interfaceId);
    }

    /// @inheritdoc IERC7996
    function supportsFeature(bytes4 feature) external pure returns (bool) {
        return ResolverFeatures.RESOLVE_MULTICALL == feature;
    }

    ////////////////////////////////////////////////////////////////////////
    // Implementation
    ////////////////////////////////////////////////////////////////////////

    /// @notice Set the resolver for "eth".
    /// @param resolver The new resolver address.
    function setETHResolver(address resolver) external onlyOwner {
        ethResolver = resolver;
    }

    /// @inheritdoc IExtendedResolver
    function resolve(
        bytes calldata name,
        bytes calldata data
    ) external view returns (bytes memory) {
        address resolver = _determineResolver(name);
        if (resolver == address(0)) {
            revert UnreachableName(name);
        }
        callResolver(resolver, name, data, false, "", BATCH_GATEWAY_PROVIDER.gateways());
    }

    /// @inheritdoc ICompositeResolver
    /// @dev This function executes over multiple steps.
    /// * `getResolver("eth") = (ethResolver, false)`
    /// * `getResolver(<not .eth>)` reverts
    /// * `getResolver(<unmigrated .eth>) = (<ENSv1 resolver>, false)`
    /// * `getResolver(<unregistered .eth) = (address(0), false)`
    function getResolver(bytes calldata name) external view returns (address, bool) {
        return (_determineResolver(name), false);
    }

    /// @inheritdoc ICompositeResolver
    function requiresOffchain(bytes calldata) external pure returns (bool) {
        return false;
    }

    /// @dev Determine if actively registered in V1.
    ///
    /// @param labelHash The labelhash of the "eth" 2LD.
    ///
    /// @return `true` if the registration is active.
    function isActiveRegistrationV1(bytes32 labelHash) public view returns (bool) {
        return NAME_WRAPPER.registrar().nameExpires(uint256(labelHash)) >= block.timestamp;
    }

    ////////////////////////////////////////////////////////////////////////
    // Internal Functions
    ////////////////////////////////////////////////////////////////////////

    /// @dev Determine underlying resolver.
    function _determineResolver(bytes memory name) internal view returns (address resolver) {
        (bool matched, , uint256 prevOffset, uint256 offset) = NameCoder.matchSuffix(
            name,
            0,
            NameCoder.ETH_NODE
        );
        if (!matched) {
            revert UnreachableName(name);
        }
        if (offset == prevOffset) {
            return ethResolver;
        }
        (bytes32 labelHash, ) = NameCoder.readLabel(name, prevOffset);
        if (isActiveRegistrationV1(labelHash)) {
            (resolver, , ) = RegistryUtils.findResolver(NAME_WRAPPER.ens(), name, 0);
            if (resolver == address(this)) {
                resolver = address(0);
            }
        }
    }
}
