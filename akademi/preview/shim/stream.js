export async function pipeline(src, dest) { for await (const c of src) dest.write(c); dest.end(); }
