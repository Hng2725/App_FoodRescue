import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { CartsController } from "./carts.controller";
import { CartsService } from "./carts.service";
import { CartRepository } from "./repositories/cart.repository";

@Module({ imports: [AccessModule], controllers: [CartsController], providers: [CartRepository, CartsService], exports: [CartRepository, CartsService] })
export class CartsModule {}
