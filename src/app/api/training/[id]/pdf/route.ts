import { GetObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { storage, trainingDocument } from "@/lib/knowledge/r2-training";
export const dynamic = "force-dynamic";
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const doc = await trainingDocument((await ctx.params).id);
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
  if (!doc) return new Response(null, {status:404, headers});
  const client = storage();
  const input = {Bucket: process.env.R2_BUCKET_NAME!, Key: String(doc.object_key)};
  if (new URL(req.url).searchParams.has("verify")) {
    const list = await client.send(new ListObjectsV2Command({Bucket:input.Bucket,Prefix:input.Key,MaxKeys:1}));
    const part = await client.send(new GetObjectCommand({...input,Range:"bytes=0-4"}));
    const signature = await part.Body?.transformToString();
    return Response.json({listed:list.Contents?.[0]?.Key===input.Key,pdf:signature==="%PDF-",range:part.ContentRange},{headers});
  }
  const url = await getSignedUrl(client, new GetObjectCommand({...input,ResponseContentType:"application/pdf",ResponseContentDisposition:"inline"}), {expiresIn:900});
  return new Response(null, {status:307, headers:{...headers,Location:url}});
}
