// Product reviews: one per customer per product, only after that product was delivered to them.
const { isActiveStatus } = require("./staff");

const DELIVERED = ["DELIVERED", "COMPLETED"];
const ACTION = "REVIEW_CREATE";

class ReviewError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// The same product sold by several shops is one product (its master product)
async function findProduct(db, productId) {
  const listing = await db.vendorProduct.findUnique({ where: { id: productId }, select: { id: true, name: true, masterProductId: true } });
  if (listing) return { listingId: listing.id, masterId: listing.masterProductId, name: listing.name };
  const master = await db.productMaster.findUnique({ where: { id: productId }, select: { id: true, name: true } });
  return master && { listingId: null, masterId: master.id, name: master.name };
}

async function saveReview(prisma, { userId, productId, rating, comment }) {
  return prisma.$transaction(async (tx) => {
    // Locks the customer, so two reviews sent at once can't both pass the check below
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
    const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true, name: true, status: true } });
    if (!user || !isActiveStatus(user.status)) throw new ReviewError(403, "Please log in again to write a review.");

    const product = await findProduct(tx, productId);
    if (!product) throw new ReviewError(404, "This product is no longer available.");

    const bought = await tx.orderItem.findFirst({
      where: {
        order: { customerId: userId, status: { in: DELIVERED } },
        OR: [
          ...(product.listingId ? [{ vendorProductId: product.listingId }] : []),
          ...(product.masterId ? [{ vendorProduct: { masterProductId: product.masterId } }] : []),
          // Old order lines were saved without the listing
          { vendorProductId: null, productName: { equals: product.name, mode: "insensitive" } },
        ],
      },
      select: { id: true },
    });
    if (!bought) throw new ReviewError(403, "You can review this product after it has been delivered to you.");

    // The reviews table has no customer column, so who reviewed what is kept in the audit log
    const productKey = `"product":${JSON.stringify(product.masterId || product.listingId)}`;
    const earlier = await tx.auditLog.findMany({ where: { userId, action: ACTION, details: { contains: productKey } }, select: { details: true } });
    const earlierIds = earlier.map((row) => JSON.parse(row.details).reviewId);
    if (earlierIds.length > 0 && (await tx.review.count({ where: { id: { in: earlierIds } } })) > 0) {
      throw new ReviewError(409, "You have already reviewed this product.");
    }

    const review = await tx.review.create({ data: { productId, name: (user.name || "").trim().slice(0, 80) || "Verified Customer", rating, comment } });
    await tx.auditLog.create({
      data: { userId, action: ACTION, details: JSON.stringify({ product: product.masterId || product.listingId, reviewId: review.id }) },
    });
    return review;
  });
}

module.exports = { ReviewError, saveReview };
