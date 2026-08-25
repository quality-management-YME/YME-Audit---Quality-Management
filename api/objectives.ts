import { executeServerlessApi } from './_serverlessHelper.ts';

export default async function handler(req: any, res: any) {
  const url = '/api/objectives' + (req.url?.includes('?') ? req.url.slice(req.url.indexOf('?')) : '');
  return executeServerlessApi(req, res, url);
}
