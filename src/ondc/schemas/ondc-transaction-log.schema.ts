import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import mongoosePaginate from 'mongoose-paginate-v2';

export type OndcTransactionLogDocument = OndcTransactionLog & Document;

@Schema({ 
  collection: 'ondc_transaction_log', 
  timestamps: true 
})
export class OndcTransactionLog {
  @Prop({ required: true })
  transaction_id: string;

  @Prop({ required: true })
  message_id: string;

  @Prop({ required: true })
  action: string;

  @Prop({ required: true })
  domain: string;

  @Prop({ required: false })
  bpp_id?: string;

  @Prop({ required: false })
  bpp_uri?: string;

  @Prop({ required: true })
  bap_id: string;

  @Prop({ required: true })
  bap_uri: string;

  @Prop({ required: true, type: Object })
  payload: any;

  @Prop({ required: false, type: Object })
  error?: any;

  @Prop({ required: false })
  status?: string;
}

export const OndcTransactionLogSchema = SchemaFactory.createForClass(OndcTransactionLog);
OndcTransactionLogSchema.plugin(mongoosePaginate);