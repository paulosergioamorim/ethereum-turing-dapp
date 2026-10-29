import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("TuringModule", (m) => {
  const counter = m.contract("Turing");

  return { counter };
});
