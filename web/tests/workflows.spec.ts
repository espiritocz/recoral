import { test, expect } from "@playwright/test";
import { fixture, recordings } from "./fixtures";

test("browser microphone recording uploads metadata and opens the saved take", async ({
  page,
  context,
}) => {
  await fixture(page);
  await context.grantPermissions(["microphone"]);
  let upload = "";
  const saved = {
    ...recordings(1)[0],
    id: "browser-take",
    title: "Browser take",
    description: "Recorded in React",
    tagIds: [],
  };
  await page.route("**/api/recordings", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    upload = route.request().postDataBuffer()?.toString() ?? "";
    await route.fulfill({ json: saved });
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Start recording", exact: true })
    .click();
  await expect(page.getByLabel("Recording title")).toBeVisible();
  await page.getByLabel("Recording title").fill(saved.title);
  await page.getByLabel("Recording description").fill(saved.description);
  await page.waitForTimeout(500);
  await page
    .getByRole("button", { name: "Stop recording", exact: true })
    .last()
    .click();
  await expect(page.getByLabel("Recording title")).toHaveValue(saved.title);
  await expect(
    page.locator('[data-recording-id="browser-take"]'),
  ).toBeVisible();
  expect(upload).toContain(saved.title);
  expect(upload).toContain(saved.description);
  expect(upload).toContain('filename="recording.webm"');
});

test("imported audio keeps its file modified timestamp", async ({ page }) => {
  await fixture(page);
  const modifiedAt = Date.UTC(2024, 3, 5, 10, 30);
  let upload = "";
  const saved = {
    ...recordings(1)[0],
    id: "imported-take",
    title: "Imported take",
    tagIds: [],
  };
  await page.route("**/api/recordings", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    upload = route.request().postDataBuffer()?.toString() ?? "";
    await route.fulfill({ json: saved });
  });
  await page.goto("/");
  await page.locator('input[type="file"][accept="audio/*"]').setInputFiles({
    name: "imported.mp3",
    mimeType: "audio/mpeg",
    buffer: Buffer.from("audio fixture"),
    lastModified: modifiedAt,
  });
  await expect.poll(() => upload).toContain("2024-04-05T10:30:00.000Z");
  expect(upload).toContain('filename="imported.mp3"');
  expect(upload).toContain('name="skipDuplicates"');
});

test("selection mode can select all visible recordings", async ({ page }) => {
  await fixture(page, { count: 3 });
  await page.goto("/");
  await page.getByRole("button", { name: "Select", exact: true }).click();
  await page.getByRole("button", { name: "Select all" }).click();
  await expect(page.getByText("3 selected")).toBeVisible();
});

test("library export produces a download and completion screen", async ({
  page,
}) => {
  await fixture(page);
  await page.route("**/api/export", (route) =>
    route.fulfill({
      contentType: "application/zip",
      headers: {
        "Content-Disposition": 'attachment; filename="recoral-test.zip"',
      },
      body: Buffer.from("zip fixture"),
    }),
  );
  await page.goto("/settings/export");
  const downloading = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download export", exact: true })
    .click();
  expect((await downloading).suggestedFilename()).toBe("recoral-test.zip");
  await expect(
    page.getByRole("heading", { name: "Export complete!" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Export again", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Download export", exact: true }),
  ).toBeVisible();
});
