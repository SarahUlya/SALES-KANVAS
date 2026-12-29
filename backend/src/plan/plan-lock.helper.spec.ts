import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { lockPlanForUpdate } from './plan-lock.helper';

function makeTransaction(rows: Array<{ id_rencana: number }>) {
  const $queryRaw = jest.fn().mockResolvedValue(rows);
  return {
    tx: { $queryRaw } as unknown as Prisma.TransactionClient,
    $queryRaw,
  };
}

describe('lockPlanForUpdate', () => {
  it('locks the requested Plan row', async () => {
    const { tx, $queryRaw } = makeTransaction([{ id_rencana: 27 }]);

    await lockPlanForUpdate(tx, 27);

    expect($queryRaw).toHaveBeenCalledTimes(1);
    expect($queryRaw.mock.calls[0][0].join('')).toContain('FOR UPDATE');
    expect($queryRaw.mock.calls[0][1]).toBe(27);
  });

  it('rejects when the Plan does not exist', async () => {
    const { tx } = makeTransaction([]);

    await expect(lockPlanForUpdate(tx, 27)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
