import handler from './index.ts';

export default async function (req: any, res: any) {
  req.url = '/api/objectives' + (req.url?.includes('?') ? req.url.slice(req.url.indexOf('?')) : '');
  return handler(req, res);
}
