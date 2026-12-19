// Serves the repository as static files, so a demo page can load the source as ES modules, exactly as written.
// Usage: node scripts/serve.js [port]
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const port = Number(process.argv[2] ?? 8080);
const types = {
	".css": "text/css",
	".html": "text/html",
	".js": "text/javascript",
	".json": "application/json",
	".jsx": "text/plain",
	".md": "text/plain",
	".png": "image/png",
	".svg": "image/svg+xml",
	".vue": "text/plain",
	".woff2": "font/woff2",
};

createServer(async (request, response) => {
	const { pathname } = new URL(request.url, "http://localhost");
	let file = resolve(join(root, decodeURIComponent(pathname)));
	try {
		if (!`${file}${sep}`.startsWith(root)) throw new Error("outside the repository");
		if ((await stat(file)).isDirectory()) {
			// Relative URLs in a page only resolve correctly when the directory URL ends with a slash.
			if (!pathname.endsWith("/")) return response.writeHead(301, { location: `${pathname}/` }).end();
			file = join(file, "index.html");
			await stat(file);
		}
		response.writeHead(200, {
			"cache-control": "no-store",
			"content-type": types[extname(file)] ?? "application/octet-stream",
		});
		createReadStream(file).pipe(response);
	} catch {
		response.writeHead(404).end("Not found");
	}
}).listen(port, () => console.log(`Demo: http://localhost:${port}/examples/tabs/`));
