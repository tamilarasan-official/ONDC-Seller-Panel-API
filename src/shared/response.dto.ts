export class ResponseDto<T> {
    success: boolean;
    message: string;
    statusCode: number;
    data?: T;
    
    constructor(success: boolean, message: string, statusCode: number, data?: T) {
      this.success = success;
      this.message = message;
      this.statusCode = statusCode;
      this.data = data;
    }
    
    static successResponse<T>(message: string, data: T, statusCode: number = 200): ResponseDto<T> {
      return new ResponseDto<T>(true, message, statusCode, data);
    }
    
    static errorResponse<T>(message: string, statusCode: number = 400, data?: T): ResponseDto<T> {
      return new ResponseDto<T>(false, message, statusCode, data);
    }
  }
  