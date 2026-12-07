import { ArrayMaxSize, IsArray, IsUUID } from "class-validator";

export class AssignStoresDto {
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID(undefined, { each: true })
  storeIds!: string[];
}
