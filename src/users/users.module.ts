import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RefreshToken } from './refresh-token.entity';
import { User } from './user.entity';

@Global()
@Module({ imports: [TypeOrmModule.forFeature([User, RefreshToken])], exports: [TypeOrmModule] })
export class UsersModule {}
