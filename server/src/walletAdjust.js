// Admin credit / debit on a customer's wallet. The balance is the sum of the ledger, read under a lock on the customer,
// so an order placed at the same moment can't spend money that is being taken away.
class WalletAdjustError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const rupees = (n) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

// amount: positive for a credit, negative for a debit
async function adjustWallet(prisma, { userId, amount, description }) {
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
    if (locked.length === 0) throw new WalletAdjustError(404, "Customer not found");
    const sum = await tx.walletTransaction.aggregate({ where: { userId, status: "COMPLETED" }, _sum: { amount: true } });
    const balance = Math.round(Number(sum._sum.amount ?? 0) * 100) / 100;
    if (amount < 0 && -amount > balance) {
      throw new WalletAdjustError(400, `This customer has only ${rupees(Math.max(0, balance))} in the wallet, so ${rupees(-amount)} can't be deducted.`);
    }
    const transaction = await tx.walletTransaction.create({ data: { userId, amount, type: "ADMIN_ADJUST", description } });
    const newBalance = Math.max(0, Math.round((balance + amount) * 100) / 100);
    await tx.user.update({ where: { id: userId }, data: { walletBalance: newBalance } });
    return { newBalance, transaction };
  });
}

module.exports = { WalletAdjustError, adjustWallet };
