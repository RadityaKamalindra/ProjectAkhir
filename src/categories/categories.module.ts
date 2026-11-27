import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Competition } from '../competitions/competition.entity';
import { Category } from './category.entity';
import { CategoriesController } from './categories.controller';

@Module({ imports: [TypeOrmModule.forFeature([Category, Competition])], controllers: [CategoriesController] })
export class CategoriesModule {}
