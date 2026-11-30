import { Body, Controller, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { FoodService } from './food.service';

@ApiTags('food')
@ApiBearerAuth()
@Controller()
export class FoodController {
  constructor(private readonly food: FoodService) {}

  @Get('restaurants')
  restaurants(@Query('q') q?: string, @Query('district') district?: string, @Query('limit') limit?: string) {
    return this.food.listRestaurants(q, district, limit ? parseInt(limit, 10) : 20);
  }

  @Post('restaurants/register')
  register(@CurrentUser() me: AuthUser, @Body() dto: Record<string, unknown>) {
    return this.food.registerRestaurant(me, dto);
  }

  @Get('restaurants/me')
  myRestaurant(@CurrentUser() me: AuthUser) {
    return this.food.myRestaurant(me);
  }

  @Get('restaurants/:id')
  restaurant(@Param('id', ParseIntPipe) id: number) {
    return this.food.getRestaurant(id);
  }

  @Get('restaurants/:id/menu')
  menu(@Param('id', ParseIntPipe) id: number, @Query('all') all?: string) {
    return this.food.menu(id, all === '1');
  }

  @Post('restaurants/me/menu')
  addMenu(@CurrentUser() me: AuthUser, @Body() dto: Record<string, unknown>) {
    return this.food.addMenuItem(me, dto);
  }

  @Put('restaurants/me/menu/:id/availability')
  availability(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('available') available: boolean) {
    return this.food.updateMenuAvailability(me, id, !!available);
  }

  @Post('food/orders')
  placeOrder(@CurrentUser() me: AuthUser, @Body() dto: {
    restaurantId: number; items: { menuId: number; quantity: number }[];
    deliveryAddress: string; deliveryInstructions?: string; scheduledFor?: string;
  }) {
    return this.food.placeOrder(me, dto);
  }

  @Get('food/orders/scheduled')
  scheduled(@CurrentUser() me: AuthUser) {
    return this.food.scheduledOrders(me);
  }

  @Post('restaurants/:id/reviews')
  addReview(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number,
            @Body() body: { rating: number; review?: string; orderId?: number }) {
    return this.food.addReview(me, id, body);
  }

  @Get('restaurants/:id/reviews')
  reviews(@Param('id', ParseIntPipe) id: number, @Query('limit') limit?: string) {
    return this.food.restaurantReviews(id, limit ? parseInt(limit, 10) : 50);
  }

  @Get('food/orders/:id/delivery')
  delivery(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.food.getFoodOrder(id, me).then((o) => ({
      orderId: o.id, status: o.status,
      scheduledFor: o.scheduled_for, estimatedDeliveryAt: o.estimated_delivery_at,
      deliveredAt: o.delivered_at,
    }));
  }

  @Get('food/orders')
  myOrders(@CurrentUser() me: AuthUser) {
    return this.food.myFoodOrders(me);
  }

  @Get('restaurants/me/orders')
  restaurantOrders(@CurrentUser() me: AuthUser) {
    return this.food.restaurantOrders(me);
  }

  @Post('food/orders/:id/status')
  orderStatus(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('status') status: string) {
    return this.food.updateFoodOrderStatus(me, id, status);
  }
}
