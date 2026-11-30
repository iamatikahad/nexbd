import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { Public } from '../../common/decorators';
import { PaymentsService } from './payments.service';

@ApiTags('payments')
@ApiBearerAuth()
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Public()
  @Get('providers')
  providers() {
    return this.payments.listProviders();
  }

  @Post('initiate')
  initiate(
    @CurrentUser() me: AuthUser,
    @Body() body: {
      providerCode: string; amountBdt: number; orderId?: number;
      purpose?: string; idempotencyKey?: string; payerPhone?: string;
    },
  ) {
    return this.payments.initiate(me, body);
  }

  @Post(':id/sandbox-confirm')
  sandboxConfirm(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.payments.sandboxConfirm(me, id);
  }

  @Post(':id/fail')
  fail(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number, @Body('reason') reason?: string) {
    return this.payments.fail(me, id, reason);
  }

  @Get('history')
  history(@CurrentUser() me: AuthUser, @Query('limit') limit?: string) {
    return this.payments.history(me, limit ? parseInt(limit, 10) : 50);
  }

  @Get('refunds')
  refunds(@CurrentUser() me: AuthUser) {
    return this.payments.listRefunds(me);
  }

  @Get(':id')
  get(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.payments.getPayment(me, id);
  }

  @Post(':id/refund')
  refund(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { amountBdt: number; reason: string },
  ) {
    return this.payments.requestRefund(me, id, body.amountBdt, body.reason);
  }

  /** Provider webhook — public, signature-verified */
  @Public()
  @Post('callback/:provider')
  callback(
    @Param('provider') provider: string,
    @Body() body: { payload: string; signature: string },
  ) {
    return this.payments.handleCallback(provider, body.payload, body.signature);
  }
}
