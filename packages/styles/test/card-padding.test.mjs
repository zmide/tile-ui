import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import * as sass from 'sass';
import { kumoCss } from '../../themes/kumo/test/theme-css.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const scss = path.join(root, 'packages/styles/scss');
const cardCss = sass.compile(path.join(scss, 'components/card.module.scss'), { loadPaths: [scss], style: 'expanded' }).css;
const defaultThemeCss = sass.compile(path.join(scss, 'theme.scss'), { loadPaths: [scss], style: 'expanded' }).css;

test('Card slots maintain symmetric outer padding across all slot combinations and theme overrides', async () => {
	const browser = await chromium.launch({ headless: true });
	try {
		const page = await browser.newPage();
		const markup = `
			<div id="full" class="card">
				<div class="cardHeader">Header</div>
				<div class="cardContent">Body</div>
				<div class="cardFooter">Footer</div>
			</div>
			<div id="no-footer" class="card">
				<div class="cardHeader">Header</div>
				<div class="cardContent">Body</div>
			</div>
			<div id="content-only" class="card">
				<div class="cardContent">Body</div>
			</div>
			<div id="header-only" class="card">
				<div class="cardHeader">Header</div>
			</div>
			<div id="footer-only" class="card">
				<div class="cardFooter">Footer</div>
			</div>
			<div id="media-top" class="card">
				<div class="media">Cover</div>
				<div class="cardContent">Body</div>
			</div>
			<div id="custom-vars" class="card" style="--tile-card-padding-x: 20px; --tile-card-padding-y: 12px;">
				<div class="cardHeader">Header</div>
				<div class="cardContent">Body</div>
			</div>
			<div id="utility-override" class="card">
				<div class="cardHeader">Header</div>
				<div class="cardContent pb-zero">Body</div>
			</div>
		`;

		const readPadding = (selector) =>
			page.locator(selector).evaluate((el) => {
				const s = getComputedStyle(el);
				return `${s.paddingTop} ${s.paddingRight} ${s.paddingBottom} ${s.paddingLeft}`;
			});

		// 1. Default unthemed @tile-ui/styles (24px default padding)
		await page.setContent(`<style>${defaultThemeCss}\n${cardCss}\n.pb-zero { padding-bottom: 0; }</style>${markup}`);

		assert.equal(await readPadding('#full .cardHeader'), '24px 24px 0px 24px');
		assert.equal(await readPadding('#full .cardContent'), '0px 24px 0px 24px');
		assert.equal(await readPadding('#full .cardFooter'), '0px 24px 24px 24px');

		assert.equal(await readPadding('#no-footer .cardHeader'), '24px 24px 0px 24px');
		assert.equal(await readPadding('#no-footer .cardContent'), '0px 24px 24px 24px');

		assert.equal(await readPadding('#content-only .cardContent'), '24px 24px 24px 24px');
		assert.equal(await readPadding('#header-only .cardHeader'), '24px 24px 24px 24px');
		assert.equal(await readPadding('#footer-only .cardFooter'), '24px 24px 24px 24px');

		assert.equal(await readPadding('#media-top .media'), '0px 0px 0px 0px');
		assert.equal(await readPadding('#media-top .cardContent'), '0px 24px 24px 24px');

		assert.equal(await readPadding('#custom-vars .cardHeader'), '12px 20px 0px 20px');
		assert.equal(await readPadding('#custom-vars .cardContent'), '0px 20px 12px 20px');

		// Consumer single-class utility override still wins because :where() adds zero specificity
		assert.equal(await readPadding('#utility-override .cardContent'), '0px 24px 0px 24px');

		// 2. With @tile-ui/theme-kumo (16px padding-x/y)
		await page.setContent(`<style>${kumoCss}\n${cardCss}\n.pb-zero { padding-bottom: 0; }</style>${markup}`);

		assert.equal(await readPadding('#full .cardHeader'), '16px 16px 0px 16px');
		assert.equal(await readPadding('#full .cardContent'), '0px 16px 0px 16px');
		assert.equal(await readPadding('#full .cardFooter'), '0px 16px 16px 16px');
		assert.equal(await readPadding('#no-footer .cardContent'), '0px 16px 16px 16px');
		assert.equal(await readPadding('#content-only .cardContent'), '16px 16px 16px 16px');
		assert.equal(await readPadding('#custom-vars .cardContent'), '0px 20px 12px 20px');
	} finally {
		await browser.close();
	}
});
