import { artifacts, execute } from "@rocketh";

export default execute(
  async ({ deploy, get, namedAccounts: { deployer } }) => {
    const nameWrapperV1 =
      get<(typeof artifacts.NameWrapper)["abi"]>("NameWrapper");

    const ethRegistry =
      get<(typeof artifacts.ETHRegistry)["abi"]>("ETHRegistry");

    const verifiableFactory =
      get<(typeof artifacts.VerifiableFactory)["abi"]>("VerifiableFactory");

    const migratedWrappedNameRegistryImpl = get<
      (typeof artifacts.MigratedWrappedNameRegistry)["abi"]
    >("MigratedWrappedNameRegistryImpl");

    await deploy("LockedMigrationController", {
      account: deployer,
      artifact: artifacts.L1LockedMigrationController,
      args: [
        nameWrapperV1.address,
        ethRegistry.address,
        verifiableFactory.address,
        migratedWrappedNameRegistryImpl.address,
      ],
    });
  },
  {
    tags: ["LockedMigrationController", "l1"],
    dependencies: [
      "NameWrapper",
      "ETHRegistry",
      "VerifiableFactory",
      "MigratedWrappedNameRegistryImpl",
    ],
  },
);
