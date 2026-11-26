import { saveImageUpload } from '@/lib/storage';
import { fail, handleError, json, requireUser } from '@/lib/http';

export async function POST(req: Request) {
  try {
    const user = requireUser();
    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) return fail(400, 'Файл не выбран');
    const result = await saveImageUpload(user.id, file);
    if (!result.ok) {
      const status = result.code === 'storage_limit' ? 413 : 400;
      return json({ error: result.message, code: result.code }, { status });
    }
    return json({
      ok: true,
      image: {
        id: result.image.id,
        width: result.image.width,
        height: result.image.height,
        size: result.image.size,
      },
      warning: result.warning ?? null,
    });
  } catch (err) {
    return handleError(err);
  }
}
