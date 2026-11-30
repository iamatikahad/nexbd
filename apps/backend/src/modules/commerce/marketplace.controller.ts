import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { MarketplaceService } from './marketplace.service';
import {
  CartItemDto,
  CheckoutDto,
  CouponAdminDto,
  CreateProductDto,
  CreateReviewDto,
  CreateSellerDto,
  ReturnRequestDto,
  ReturnReviewDto,
  UpdateProductDto,
  VariantDto,
} from './dto/commerce.dto';

@ApiTags('marketplace')
@ApiBearerAuth()
@Controller()
export class MarketplaceController {
  constructor(private readonly mkt: MarketplaceService) {}

  // categories
  @Get('categories')
  categories() {
    return this.mkt.listCategories();
  }

  // sellers
  @Post('sellers/register')
  registerSeller(@CurrentUser() me: AuthUser, @Body() dto: CreateSellerDto) {
    return this.mkt.registerSeller(me, dto);
  }

  @Get('sellers/me')
  mySeller(@CurrentUser() me: AuthUser) {
    return this.mkt.mySeller(me);
  }

  @Get('sellers')
  sellers(@Query('status') status?: string) {
    return this.mkt.listSellers(status);
  }

  @Get('sellers/:id')
  seller(@Param('id', ParseIntPipe) id: number) {
    return this.mkt.getSeller(id);
  }

  // products
  @Post('products')
  createProduct(@CurrentUser() me: AuthUser, @Body() dto: CreateProductDto) {
    return this.mkt.createProduct(me, dto);
  }

  @Get('products/search')
  search(
    @Query('q') q?: string,
    @Query('categoryId') categoryId?: string,
    @Query('minPrice') minPrice?: string,
    @Query('maxPrice') maxPrice?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.mkt.searchProducts(
      q,
      categoryId ? parseInt(categoryId, 10) : undefined,
      minPrice ? parseFloat(minPrice) : undefined,
      maxPrice ? parseFloat(maxPrice) : undefined,
      limit ? parseInt(limit, 10) : 20,
      offset ? parseInt(offset, 10) : 0,
    );
  }

  @Get('products/mine')
  myProducts(@CurrentUser() me: AuthUser) {
    return this.mkt.myProducts(me);
  }

  @Get('products/:id')
  product(@Param('id', ParseIntPipe) id: number) {
    return this.mkt.getProduct(id);
  }

  @Put('products/:id')
  updateProduct(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: UpdateProductDto) {
    return this.mkt.updateProduct(me, id, dto);
  }

  @Get('products/:id/reviews')
  reviews(@Param('id', ParseIntPipe) id: number, @Query('limit') limit?: string) {
    return this.mkt.productReviews(id, limit ? parseInt(limit, 10) : 20);
  }

  @Post('products/:id/reviews')
  addReview(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: CreateReviewDto) {
    return this.mkt.addReview(me, id, dto);
  }

  // cart
  @Get('cart')
  cart(@CurrentUser() me: AuthUser) {
    return this.mkt.getCart(me);
  }

  @Post('cart/items')
  addCart(@CurrentUser() me: AuthUser, @Body() dto: CartItemDto) {
    return this.mkt.addToCart(me, dto);
  }

  @Put('cart/items/:id')
  updateCart(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('quantity') quantity: number) {
    return this.mkt.updateCartItem(me, id, quantity);
  }

  @Delete('cart/items/:id')
  removeCart(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.mkt.removeCartItem(me, id);
  }

  @Delete('cart')
  clearCart(@CurrentUser() me: AuthUser) {
    return this.mkt.clearCart(me);
  }

  // orders
  @Post('orders/checkout')
  checkout(@CurrentUser() me: AuthUser, @Body() dto: CheckoutDto) {
    return this.mkt.checkout(me, dto);
  }

  @Get('orders')
  myOrders(@CurrentUser() me: AuthUser, @Query('status') status?: string) {
    return this.mkt.listMyOrders(me, status);
  }

  @Get('orders/:id')
  order(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.mkt.getOrder(id, me.id);
  }

  @Get('orders/:id/tracking')
  orderTracking(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.mkt.orderTracking(id, me.id);
  }

  // wishlist
  @Get('wishlist')
  wishlist(@CurrentUser() me: AuthUser) {
    return this.mkt.wishlist(me);
  }

  @Post('wishlist/:productId')
  toggleWishlist(@CurrentUser() me: AuthUser, @Param('productId', ParseIntPipe) productId: number) {
    return this.mkt.toggleWishlist(me, productId);
  }

  // product variants
  @Get('products/:id/variants')
  variants(@Param('id', ParseIntPipe) id: number) {
    return this.mkt.listVariants(id);
  }

  @Post('products/:id/variants')
  createVariant(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number,
                @Body() body: VariantDto) {
    return this.mkt.createVariant(me, id, body);
  }

  @Put('products/:id/variants/:variantId')
  updateVariant(@CurrentUser() me: AuthUser,
                @Param('id', ParseIntPipe) id: number,
                @Param('variantId', ParseIntPipe) variantId: number,
                @Body() body: VariantDto) {
    return this.mkt.updateVariant(me, id, variantId, body);
  }

  @Delete('products/:id/variants/:variantId')
  deleteVariant(@CurrentUser() me: AuthUser,
                @Param('id', ParseIntPipe) id: number,
                @Param('variantId', ParseIntPipe) variantId: number) {
    return this.mkt.deleteVariant(me, id, variantId);
  }

  // returns & refunds
  @Post('orders/:id/return')
  requestReturn(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number,
                @Body() body: ReturnRequestDto) {
    return this.mkt.requestReturn(me, id, body);
  }

  @Get('returns/mine')
  myReturns(@CurrentUser() me: AuthUser) {
    return this.mkt.myReturns(me);
  }

  @Get('seller/returns')
  sellerReturns(@CurrentUser() me: AuthUser) {
    return this.mkt.sellerReturns(me);
  }

  @Post('returns/:id/review')
  reviewReturn(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number,
               @Body() body: ReturnReviewDto) {
    return this.mkt.reviewReturn(me, id, body.action, body.note);
  }

  // coupons administration (platform admins see all; sellers manage their own)
  @Get('coupons')
  coupons(@CurrentUser() me: AuthUser) {
    return this.mkt.listCoupons(me);
  }

  @Post('coupons')
  createCoupon(@CurrentUser() me: AuthUser, @Body() body: CouponAdminDto) {
    return this.mkt.upsertCoupon(me, null, body);
  }

  @Put('coupons/:id')
  updateCoupon(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number,
               @Body() body: CouponAdminDto) {
    return this.mkt.upsertCoupon(me, id, body);
  }

  @Get('seller/orders')
  sellerOrders(@CurrentUser() me: AuthUser, @Query('status') status?: string) {
    return this.mkt.sellerOrders(me, status);
  }

  @Post('orders/:id/status')
  orderStatus(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { status: string; note?: string },
  ) {
    return this.mkt.updateOrderStatus(me, id, body.status, body.note);
  }

  // ---------- marketplace 2.0 ----------
  @Get('store/:slug')
  storefront(@Param('slug') slug: string) {
    return this.mkt.getStorefront(slug);
  }

  @Get('storefront/me')
  myStorefront(@CurrentUser() me: AuthUser) {
    return this.mkt.myStorefront(me);
  }

  @Post('storefront')
  upsertStorefront(@CurrentUser() me: AuthUser,
      @Body() body: { slug?: string; name?: string; description?: string; theme?: unknown; isPublished?: boolean }) {
    return this.mkt.upsertStorefront(me, body);
  }

  @Get('auctions')
  auctions(@Query('status') status?: string) {
    return this.mkt.listAuctions(status);
  }

  @Get('auctions/:id')
  auction(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.mkt.getAuction(id, me);
  }

  @Post('auctions')
  createAuction(@CurrentUser() me: AuthUser, @Body() body: {
    productId: number; title?: string; description?: string;
    startingPriceBdt: number; buyNowPriceBdt?: number; startsAt: string; endsAt: string;
  }) {
    return this.mkt.createAuction(me, body);
  }

  @Post('auctions/:id/bids')
  placeBid(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('amountBdt') amountBdt: number) {
    return this.mkt.placeBid(me, id, Number(amountBdt));
  }

  @Get('auctions/me/bids')
  myBids(@CurrentUser() me: AuthUser) {
    return this.mkt.myBids(me);
  }

  @Post('auctions/:id/settle')
  settleAuction(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.mkt.settleAuction(me, id);
  }

  @Get('flash-sales')
  flashSales() {
    return this.mkt.listFlashSales();
  }

  @Post('flash-sales')
  createFlashSale(@CurrentUser() me: AuthUser, @Body() body: {
    productId: number; salePriceBdt: number; startsAt: string; endsAt: string;
  }) {
    return this.mkt.createFlashSale(me, body);
  }

  @Post('orders/:id/dispute')
  createDispute(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number,
      @Body() body: { reason: string; details?: string }) {
    return this.mkt.createDispute(me, id, body);
  }

  @Get('disputes/mine')
  myDisputes(@CurrentUser() me: AuthUser) {
    return this.mkt.myDisputes(me);
  }

  @Post('disputes/:id/review')
  reviewDispute(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number,
      @Body() body: { status: string; resolution?: string }) {
    return this.mkt.reviewDispute(me, id, body);
  }
}
