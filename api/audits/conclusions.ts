import handler from '../index';

export default async function (req: any, res: any) {
  req.url = '/api/audits/conclusions';
  return handler(req, res);
}
