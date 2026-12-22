/* global render, document, Image */
const {chromium} = require('playwright-chromium');
const path = require('path');
const test = require('tap').test;

const comparePixels = async first => {
    const bitmap = document.createElement('canvas');
    bitmap.width = 128;
    bitmap.height = 96;
    bitmap.reusable = false;
    const pen = bitmap.getContext('2d');
    pen.fillStyle = '#2468ac';
    pen.fillRect(8, 8, 112, 80);
    pen.beginPath();
    pen.arc(64, 48, 96 / 2.2, 0, 2 * Math.PI);
    pen.fillStyle = 'rgba(1,110,232,.33)';
    pen.fill();

    const image = new Image();
    image.src = `data:image/svg+xml,${encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="96">' +
        '<ellipse cx="64" cy="48" rx="52" ry="43" fill="#8e1924" opacity=".64"/>' +
        '<path d="M19 3L60 87L77 33Z" fill="#1587bd"/></svg>'
    )}`;
    await image.decode();
    const empty = document.createElement('canvas');
    empty.width = bitmap.width;
    empty.height = bitmap.height;

    const skinId = render.createBitmapSkin(bitmap, 1);
    const silhouette = render._allSkins[skinId]._silhouette;
    const reference = document.createElement('canvas');
    const inputs = [first === 'svg' ? image : bitmap, image, image, bitmap, empty, bitmap];
    const differences = [];
    for (const [frame, source] of inputs.entries()) {
        const {width, height} = source;
        // Reproduce the original shared HTML canvas, including its resize on every read.
        reference.width = width;
        reference.height = height;
        const ctx = reference.getContext('2d');
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(source, 0, 0, width, height);
        const expected = ctx.getImageData(0, 0, width, height).data;

        silhouette.update(source);
        silhouette.unlazy();
        const actual = silhouette._colorData;
        const mismatch = expected.findIndex((value, index) => value !== actual[index]);
        if (mismatch !== -1) differences.push([frame, mismatch]);
    }
    return differences;
};

test('Silhouette preserves RGBA across the first and subsequent reads', async t => {
    const browser = await chromium.launch();
    try {
        for (const first of ['canvas', 'svg']) {
            const page = await browser.newPage();
            await page.goto(`file://${path.resolve(__dirname, 'index.html')}`);
            t.same(await page.evaluate(comparePixels, first), [], `first input is ${first}`);
            await page.close();
        }
    } finally {
        await browser.close();
    }
});
