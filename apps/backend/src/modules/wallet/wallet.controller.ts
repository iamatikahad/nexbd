import { Body, Controller, Get, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/current-user.decorator';
import { WalletService } from './wallet.service';

@ApiTags('wallet')
@ApiBearerAuth()
@Controller('wallet')
export class WalletController {
  constructor(private readonly wallet: WalletService) {}

  @Get()
  overview(@CurrentUser() me: AuthUser) {
    return this.wallet.overview(me);
  }

  @Put('pin')
  setPin(@CurrentUser() me: AuthUser, @Body() body: { pin: string; currentPin?: string }) {
    return this.wallet.setPin(me, body.pin, body.currentPin);
  }

  @Post('topup')
  topup(@CurrentUser() me: AuthUser, @Body() body: { amountBdt: number; note?: string }) {
    return this.wallet.topup(me, body.amountBdt, body.note);
  }

  @Post('send')
  send(@CurrentUser() me: AuthUser, @Body() body: {
    toUserId?: number; toPhone?: string; amountBdt: number; pin: string; note?: string;
  }) {
    return this.wallet.send(me, body);
  }

  @Post('withdraw')
  withdraw(@CurrentUser() me: AuthUser, @Body() body: { amountBdt: number; pin: string; note?: string }) {
    return this.wallet.withdraw(me, body.amountBdt, body.pin, body.note);
  }

  @Get('transactions')
  transactions(@CurrentUser() me: AuthUser, @Query('limit') limit?: string, @Query('type') type?: string) {
    return this.wallet.transactions(me, { limit: limit ? parseInt(limit, 10) : 50, type });
  }
}
