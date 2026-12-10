// 中国银行汇率原始页面；与 exchange-rate 接口共用同一份边缘缓存。
import { getBocRatesPage } from './_中国银行数据.js';

export function onRequest(context) {
  return getBocRatesPage(context, 0);
}
