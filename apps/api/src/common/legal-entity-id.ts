import { BadRequestException } from '@nestjs/common';
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}
export function legalEntityId(value?: string): string {
  if (!value) throw new BadRequestException('legalEntityId query parameter is required');
  if (!UUID.test(value)) throw new BadRequestException('legalEntityId must be a UUID');
  return value;
}

export function optionalUuid(value: string | undefined, label: string): string | undefined {
  if (!value) return undefined;
  if (!UUID.test(value)) throw new BadRequestException(`${label} must be a UUID`);
  return value;
}
