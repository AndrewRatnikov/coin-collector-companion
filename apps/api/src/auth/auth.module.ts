import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { EmailModule } from '../email/email.module';
import { GOOGLE_AUTH_CLIENT, GoogleLibraryAuthClient } from './google-auth.client';
import { GoogleAuthController } from './google-auth.controller';
import { GoogleSignInService } from './google-sign-in.service';
import { PasswordResetService } from './password-reset.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import { TokenService } from './token.service';

@Module({
  imports: [
    PassportModule,
    EmailModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
        signOptions: { algorithm: 'HS256', expiresIn: '15m' },
      }),
    }),
  ],
  controllers: [AuthController, GoogleAuthController],
  providers: [
    AuthService,
    JwtStrategy,
    TokenService,
    PasswordResetService,
    GoogleSignInService,
    { provide: GOOGLE_AUTH_CLIENT, useClass: GoogleLibraryAuthClient },
  ],
})
export class AuthModule {}
