import handler from '../index';

export default async function (req: any, res: any) {
  req.url = '/api/auth/session';
  return handler(req, res);
}
