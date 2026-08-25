import handler from '../index';

export default async function (req: any, res: any) {
  req.url = '/api/auth/logout';
  return handler(req, res);
}
