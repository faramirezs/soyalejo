process.env.ASTRO_NODE_AUTOSTART = "disabled";

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";

const { handler } = await import("../dist/server/entry.mjs");

let server;
let origin;

before(async () => {
	server = createServer(handler);
	server.listen(0, "127.0.0.1");
	await once(server, "listening");
	const address = server.address();
	assert.ok(address && typeof address === "object");
	origin = `http://127.0.0.1:${address.port}`;
});

after(async () => {
	await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

function fetchPage(path, accept) {
	return fetch(`${origin}${path}`, {
		headers: accept ? { Accept: accept } : undefined,
		redirect: "manual",
	});
}

function plainText(html) {
	return html
		.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
		.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
		.replace(/<[^>]+>/g, " ")
		.replace(/\s+/g, " ")
		.trim();
}

function hasVaryAccept(response) {
	return (response.headers.get("vary") || "")
		.split(",")
		.some((value) => value.trim().toLowerCase() === "accept");
}

test("homepage serves the professional narrative", async () => {
	const response = await fetchPage("/");
	const html = await response.text();

	assert.equal(response.status, 200);
	assert.match(response.headers.get("content-type") || "", /^text\/html/);
	assert.ok(hasVaryAccept(response));
	assert.equal((html.match(/<h1\b/gi) || []).length, 1);
	const text = plainText(html);
	assert.match(html, /<strong[^>]*>software engineer<\/strong> in Berlin/);
	assert.match(text, /I build backend systems, integrations, and automations/);
	assert.match(
		text,
		/I’m currently looking for opportunities in Backend, DevOps, integrations, automation, and forward-deployed engineering\s*,\s*including internships\./,
	);
	assert.match(text, /I came to software from business, not the other way around\./);
	assert.match(text, /See my career timeline for the full path\./);
	assert.match(
		html,
		/<meta name="description" content="Software engineer in Berlin\. Backend services, automation, and infrastructure\. Ex-founder\. 42 Berlin\.">/,
	);
	assert.doesNotMatch(html, /Automation &amp; Integrations Engineer/);
	assert.match(html, /href="\/work"/);
	assert.doesNotMatch(html, /href="\/work\//);
	assert.doesNotMatch(html, /Case Stud/i);
	assert.ok(text.length > 300);
	assert.match(html, /<link rel="canonical" href="https:\/\/soyalejo\.com\/">/);
	assert.match(html, /<meta property="og:type" content="website">/);

	const schemas = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(
		([, value]) => JSON.parse(value),
	);
	const person = schemas.find((schema) => schema["@type"] === "Person");
	assert.equal(person?.name, "Alejandro Ramírez");
	assert.equal(person?.jobTitle, "Software Engineer");
	assert.match(person?.description, /backend services, automation, and infrastructure/i);
	assert.equal(person?.url, "https://soyalejo.com/");
	assert.ok(Array.isArray(person?.sameAs) && person.sameAs.length >= 2);
	assert.equal(person?.contactPoint?.email, "faramirezs@gmail.com");
	assert.deepEqual(person?.address, {
		"@type": "PostalAddress",
		addressLocality: "Berlin",
		addressCountry: "DE",
	});
});

test("German home page keeps the language toggle", async () => {
	const response = await fetchPage("/?lang=de");
	const html = await response.text();

	assert.equal(response.status, 200);
	assert.match(html, /<html lang="de"[^>]*>/);
	assert.match(html, /Hi, ich bin/);
	assert.match(html, /<strong[^>]*>Softwareentwickler<\/strong> in Berlin/);
	assert.match(html, /href="\/\?lang=de"/);
	const text = plainText(html);
	assert.match(text, /Ich baue Backend-Systeme, Integrationen und Automatisierungen/);
	assert.match(
		text,
		/Aktuell suche ich nach Möglichkeiten in Backend, DevOps, Integrationen, Automatisierung und Forward-Deployed-Engineering\s*,\s*einschließlich Praktika\./,
	);
	assert.match(text, /Ich bin über das Business zur Software gekommen/);
	assert.match(text, /Sieh dir meine Karriere-Timeline an, um den gesamten Weg zu sehen\./);

	const markdown = await fetchPage("/?lang=de", "text/markdown");
	const body = await markdown.text();
	assert.equal(markdown.status, 200);
	assert.match(body, /^# Hi, ich bin Alejandro Ramírez, Softwareentwickler in Berlin\./m);
	assert.match(body, /Ich baue Backend-Systeme/);
	assert.match(body, /Karriere-Timeline/);
});

test("homepage negotiates Markdown and honors specific exclusions", async () => {
	const markdown = await fetchPage("/", "text/markdown");
	assert.equal(markdown.status, 200);
	assert.equal(markdown.headers.get("content-type"), "text/markdown; charset=utf-8");
	assert.ok(hasVaryAccept(markdown));
	assert.match(
		await markdown.text(),
		/^# Hi, I’m Alejandro Ramírez, a software engineer in Berlin\./m,
	);

	const wildcard = await fetchPage("/", "text/html;q=0, */*;q=1");
	assert.equal(wildcard.status, 200);
	assert.equal(wildcard.headers.get("content-type"), "text/markdown; charset=utf-8");
	assert.doesNotMatch(await wildcard.text(), /<!doctype/i);
});

test("HTML documents reject unsupported negotiated representations", async () => {
	const response = await fetchPage("/", "application/json");
	assert.equal(response.status, 406);
	assert.equal(response.headers.get("content-type"), "text/plain; charset=utf-8");
	assert.ok(hasVaryAccept(response));
	assert.equal(await response.text(), "Not Acceptable\n");
});

test("removed pages and case studies are real 404 responses", async () => {
	for (const path of [
		"/about",
		"/contact",
		"/privacy",
		"/work/sumup-lexware-fail-closed",
		"/work/hamberger-invoices-lexware",
		"/work/payout-evidence-attachments",
		"/work/jurisdata-ticket-intake",
	]) {
		const response = await fetchPage(path);
		assert.equal(response.status, 404, path);
		assert.match(await response.text(), /Page not found/, path);

		const markdown = await fetchPage(path, "text/markdown");
		assert.equal(markdown.status, 404, path);
		assert.equal(markdown.headers.get("content-type"), "text/markdown; charset=utf-8", path);
		assert.match(await markdown.text(), /\[Home\].*\[Work\].*\[Agent guide\]/s, path);
	}
});

test("work page renders the career timeline and Markdown", async () => {
	const response = await fetchPage("/work");
	const html = await response.text();

	assert.equal(response.status, 200);
	assert.ok(hasVaryAccept(response));
	assert.match(html, /<h1[^>]*>Work<\/h1>/);
	assert.match(html, /class="entry-sections"/);
	assert.match(html, /class="entry-meta"/);
	for (const company of [
		"Ko Kitchen",
		"42 Berlin",
		"Freelance",
		"JurisDATA",
		"Impulso Raiz",
		"Municipality of El Retiro",
		"Serenata Paisa",
	]) {
		assert.match(html, new RegExp(company), company);
	}
	assert.match(html, /Aug 2024 – Present/);
	assert.match(html, /Apr 2024 – Jul 2026/);
	assert.match(html, /Jan 2013 – Oct 2016/);
	assert.match(html, /href="https:\/\/club\.kokitchen\.berlin\/"/);
	assert.match(html, /Software Engineering, Core Curriculum/);
	assert.match(html, /Antioquia, Colombia/);
	assert.doesNotMatch(html, /20XX/);
	assert.doesNotMatch(html, /Selected work/i);
	assert.doesNotMatch(html, /href="\/work\//);
	assert.doesNotMatch(html, /Case Stud/i);

	const markdown = await fetchPage("/work", "text/markdown");
	const body = await markdown.text();
	assert.equal(markdown.status, 200);
	assert.equal(markdown.headers.get("content-type"), "text/markdown; charset=utf-8");
	assert.match(body, /^# Work/m);
	assert.match(body, /## \[Ko Kitchen\]\(https:\/\/club\.kokitchen\.berlin\/\)/);
	assert.match(body, /## \[JurisDATA\]\(https:\/\/jurisdata\.me\)/);
	assert.match(body, /## \[42 Berlin\]\(https:\/\/42berlin\.de\)/);
	assert.match(body, /\*\*Software Engineer\*\* · Berlin — Aug 2024 – Present/);
	assert.match(body, /1,870 hours/);
	assert.doesNotMatch(body, /soyalejo\.com\/work\//);
});

test("llms.txt describes only home and work", async () => {
	const response = await fetchPage("/llms.txt");
	const body = await response.text();

	assert.equal(response.status, 200);
	assert.match(body, /\[Home\]\(https:\/\/soyalejo\.com\/\)/);
	assert.match(body, /\[Work\]\(https:\/\/soyalejo\.com\/work\)/);
	assert.match(body, /software engineer in Berlin/);
	assert.doesNotMatch(body, /Automation and Integrations Engineer/);
	assert.doesNotMatch(body, /\[About\]|\[Contact\]|\[Privacy\]|\[Technical tutorials\]|RSS feed/);
});
