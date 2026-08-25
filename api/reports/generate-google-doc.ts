import { executeServerlessApi } from '../_serverlessHelper.ts';

export default async function handler(req: any, res: any) {
  return executeServerlessApi(req, res, '/api/reports/generate-google-doc');
}
