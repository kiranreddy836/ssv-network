// PoC: Fee-raise execution can be missed if the execution window is too short.
// This demonstrates Immunefi "Block stuffing" (Medium). We make the window tiny,
// declare a fee raise, then show executeOperatorFee() reverts after the window.

import { owners, initializeContract, registerOperators, CONFIG } from '../helpers/contract-helpers';
import { time } from '@nomicfoundation/hardhat-network-helpers';
import { expect } from 'chai';

describe('PoC: Block-stuffing grief on fee execution window', () => {
  let ssvNetwork: any;
  let initialFee: bigint;

  beforeEach(async () => {
    const meta = await initializeContract();
    ssvNetwork = meta.ssvNetwork;

    // Use a valid fee respecting divisibility/mins in repo config
    initialFee = CONFIG.minimalOperatorFee; // 1_000_000_000n
  });

  it('missed execution window -> ApprovalNotWithinTimeframe', async () => {
    // Register an operator owned by owners[2]
    const [operatorId] = await registerOperators(2, 1, initialFee);

    // Tighten the approval + execute windows via DAO (owner is owners[0])
    await ssvNetwork.write.updateDeclareOperatorFeePeriod([0], { account: owners[0].account });
    await ssvNetwork.write.updateExecuteOperatorFeePeriod([2], { account: owners[0].account }); // 2 seconds window

    // Operator declares a small valid increase (+10% fits defaults)
    const newFee = initialFee + initialFee / 10n;
    await ssvNetwork.write.declareOperatorFee([operatorId, newFee], { account: owners[2].account });

    // Simulate "stuffing": time passes beyond the short execution window
    await time.increase(3); // > 2s

    // Now executing is too late and must revert
    await expect(
      ssvNetwork.write.executeOperatorFee([operatorId], { account: owners[2].account })
    ).to.be.rejectedWith('ApprovalNotWithinTimeframe');
  });

  it('control: executes successfully within window', async () => {
    const [operatorId] = await registerOperators(2, 1, initialFee);

    await ssvNetwork.write.updateDeclareOperatorFeePeriod([0], { account: owners[0].account });
    await ssvNetwork.write.updateExecuteOperatorFeePeriod([5], { account: owners[0].account }); // 5s window

    const newFee = initialFee + initialFee / 10n;
    await ssvNetwork.write.declareOperatorFee([operatorId, newFee], { account: owners[2].account });

    await time.increase(1); // still inside window

    await ssvNetwork.write.executeOperatorFee([operatorId], { account: owners[2].account });
  });
});
