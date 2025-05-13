export class CustomizationCategoryResponseDto {

    id: number;
    name: string;
    default: boolean;
    field_type: number;
    minimum: number;
    maximum: number;
    sequence: number;

}

export class CustomizationCategoryConfigResponseDto {
    id: number;
    field_type: number;
    minimum: number;
    maximum: number;
    sequence: number;
}