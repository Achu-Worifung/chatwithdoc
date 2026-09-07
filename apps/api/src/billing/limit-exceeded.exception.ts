import { ForbiddenException } from '@nestjs/common';
import type { LimitExceededBody, LimitType } from '@chatwithdoc/shared-types';

export class LimitExceededException extends ForbiddenException {
  constructor(limitType: LimitType, planId: string, message: string) {
    const body: LimitExceededBody = {
      statusCode: 403,
      error: 'LimitExceeded',
      limitType,
      planId,
      message,
    };
    super(body);
  }
}
