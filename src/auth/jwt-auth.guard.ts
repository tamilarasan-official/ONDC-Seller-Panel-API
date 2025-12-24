import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';
import { verifyAccessToken } from '../shared/utils/jwt';
import { ResponseDto } from 'src/shared/response.dto';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const openRoutes = [
      /^\/auth(\/|$)/,
      /^\/otp(\/|$)/,
      /^\/public(\/|$)/,
      { method: 'POST', pattern: /^\/stores\/registration(\/|$)/ },
      { method: 'GET', pattern: /^\/category(\/|$)/ },
      { method: 'GET', pattern: /^\/locations\/states(\/|$)/ },
      { method: 'GET', pattern: /^\/locations\/cities(\/|$)/ },
      { method: 'GET', pattern: /^\/locations\/pincodes(\/|$)/ },
      { method: 'POST', pattern: /^\/orders(\/|$)/ },
      { method: 'POST', pattern: /^\/orders\/create-invoice(\/|$)/ },
      { method: 'POST', pattern: /^\/orders\/return(\/|$)/ },
      { method: 'POST', pattern: /^\/ondc\/stores(\/|$)/ },
      { method: 'POST', pattern: /^\/ondc\/products(\/|$)/ },
      { method: 'GET', pattern: /^\/invoices\/[^/]+\/packing-label(\/|$)/ },
      { method: 'POST', pattern: /^\/users\/.*user-register/ },
      { method: 'GET', pattern: /^\/maps\/token(\/|$)/ },
      { method: 'GET', pattern: /^\/maps\/search(\/|$)/ },
      { method: 'POST', pattern: /^\/ondc\/delivery_charges(\/|$)/ },
      { method: 'GET', pattern: /^\/ondc\/transactions(\/|$)/ },
      { method: 'POST', pattern: /^\/users\/request-account-deletion(\/|$)/ },
      { method: 'POST', pattern: /^\/orders\/webhook\/delivery-partner\/status(\/|$)/ },
      { method: 'POST', pattern: /^\/orders\/webhook\/delivery-partner\/rider-status(\/|$)/ },
      { method: 'POST', pattern: /^\/orders\/webhook\/delivery-partner\/location-status(\/|$)/ },
      { method: 'GET', pattern: /^\/ondc\/order-details(\/|$)/ },
      { method: 'POST', pattern: /^\/reviews(\/|$)/ },
      { method: 'POST', pattern: /^\/ondc\/sync-store-to-buyer(\/|$)/ },
      { method: 'GET', pattern: /^\/orders\/list\/by-external-order-id(\/|$)/ },
      { method: 'POST', pattern: /^\/invoices\/cancel-by-order(\/|$)/ },
    ];
    if (
      openRoutes.some((route) => {
        if (route instanceof RegExp) {
          return route.test(request.path);
        }
        if (
          typeof route === 'object' &&
          route.method &&
          route.pattern instanceof RegExp
        ) {
          return (
            request.method === route.method && route.pattern.test(request.path)
          );
        }
        return false;
      })
    ) {
      return true;
    }

    const authHeader = request.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token)
      throw new ResponseDto(false, 'Authentication token required', 401);
    const orgCode = request.headers['org-code'] || '';
    if (!orgCode) {
      throw new ResponseDto(false, 'Missing Header - Organization code required', 401);
    }

    try {
      const user = verifyAccessToken(token);
      (request as any).user = user;
      return true;
    } catch {
      throw new ResponseDto(false, 'Provided token expired or invalid', 401);
    }
  }
}
