import handler from '../index.ts';

export default async function (req: any, res: any) {
  req.url = '/api/submissions/batch';
  return handler(req, res);
}
