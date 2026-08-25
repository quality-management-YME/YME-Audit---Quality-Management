import handler from '../index';

export default async function (req: any, res: any) {
  // Ensure req.url is explicitly normalized for this endpoint
  req.url = '/api/auth/login';
  return handler(req, res);
}
