import { describe, it, expect, vi, beforeEach } from "vitest";
import { extractPublicIdAndType, generateCloudinarySignature } from "../src/server/cloudinaryService";
import { getPublicIdFromUrl } from "../src/utils/cloudinary";

describe("Cloudinary Public ID Extraction & Deletion Handling", () => {
  it("correctly extracts publicId and resourceType from camera-named images (IMG_*, DSC_*, etc.)", () => {
    const urls = [
      "https://res.cloudinary.com/demo/image/upload/v1710000000/IMG_1234.jpg",
      "https://res.cloudinary.com/demo/image/upload/IMG_1234.jpg",
      "https://res.cloudinary.com/demo/image/upload/v1710000000/DSC_0001.png",
      "https://res.cloudinary.com/demo/image/upload/v1710000000/alpine_tracker/u1/my_photo.jpg",
      "https://res.cloudinary.com/demo/image/upload/w_1200,c_fill/v1710000000/alpine_tracker/u1/img_99.webp",
      "https://res.cloudinary.com/demo/image/upload/w_1200,c_fill/alpine_tracker/u1/img_99.webp",
    ];

    expect(extractPublicIdAndType(urls[0])).toEqual({
      publicId: "IMG_1234",
      resourceType: "image",
      cloudName: "demo",
      originalExtension: ".jpg",
    });

    expect(extractPublicIdAndType(urls[1])).toEqual({
      publicId: "IMG_1234",
      resourceType: "image",
      cloudName: "demo",
      originalExtension: ".jpg",
    });

    expect(extractPublicIdAndType(urls[2])).toEqual({
      publicId: "DSC_0001",
      resourceType: "image",
      cloudName: "demo",
      originalExtension: ".png",
    });

    expect(extractPublicIdAndType(urls[3])).toEqual({
      publicId: "alpine_tracker/u1/my_photo",
      resourceType: "image",
      cloudName: "demo",
      originalExtension: ".jpg",
    });

    expect(extractPublicIdAndType(urls[4])).toEqual({
      publicId: "alpine_tracker/u1/img_99",
      resourceType: "image",
      cloudName: "demo",
      originalExtension: ".webp",
    });

    expect(extractPublicIdAndType(urls[5])).toEqual({
      publicId: "alpine_tracker/u1/img_99",
      resourceType: "image",
      cloudName: "demo",
      originalExtension: ".webp",
    });
  });

  it("extracts publicId on client-side getPublicIdFromUrl accurately", () => {
    expect(getPublicIdFromUrl("https://res.cloudinary.com/demo/image/upload/v1710000000/IMG_1234.jpg")).toBe("IMG_1234");
    expect(getPublicIdFromUrl("https://res.cloudinary.com/demo/image/upload/IMG_1234.jpg")).toBe("IMG_1234");
    expect(getPublicIdFromUrl("https://res.cloudinary.com/demo/image/upload/w_800,c_fill/alpine_tracker/u1/photo.jpg")).toBe("alpine_tracker/u1/photo");
  });

  it("handles raw resources like GPX and JSON files preserving their extension", () => {
    const rawGpx = "https://res.cloudinary.com/demo/raw/upload/v1710000000/alpine_tracker/u1/track.gpx";
    const rawJson = "https://res.cloudinary.com/demo/raw/upload/alpine_tracker/u1/data.json";

    expect(extractPublicIdAndType(rawGpx)).toEqual({
      publicId: "alpine_tracker/u1/track.gpx",
      resourceType: "raw",
      cloudName: "demo",
      originalExtension: ".gpx",
    });

    expect(extractPublicIdAndType(rawJson)).toEqual({
      publicId: "alpine_tracker/u1/data.json",
      resourceType: "raw",
      cloudName: "demo",
      originalExtension: ".json",
    });
  });

  it("generates correct Cloudinary SHA-1 signatures for delete calls", () => {
    const params = { public_id: "IMG_1234", timestamp: 1710000000 };
    const secret = "test_secret_12345";
    const sig = generateCloudinarySignature(params, secret);
    expect(typeof sig).toBe("string");
    expect(sig.length).toBe(40); // SHA-1 hex string is 40 characters
  });
});
