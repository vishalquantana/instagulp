#!/usr/bin/env python3
"""Instagram scraper using instagrapi. Outputs JSON to stdout.

Requires INSTAGRAM_USERNAME and INSTAGRAM_PASSWORD env vars.
Uses a logged-in session so it can access any public/followed profile.

Usage:
    python3 scrape.py <username> <limit>
"""

import json
import sys
import os


def main():
    if len(sys.argv) < 3:
        print("Usage: scrape.py <username> <limit>", file=sys.stderr)
        sys.exit(1)

    username = sys.argv[1]
    limit = int(sys.argv[2])

    ig_user = os.environ.get("INSTAGRAM_USERNAME")
    ig_pass = os.environ.get("INSTAGRAM_PASSWORD")

    if not ig_user or not ig_pass:
        print("INSTAGRAM_USERNAME and INSTAGRAM_PASSWORD required", file=sys.stderr)
        sys.exit(1)

    from instagrapi import Client

    cl = Client()
    try:
        cl.login(ig_user, ig_pass)
    except Exception as e:
        print(f"Login failed: {str(e)}", file=sys.stderr)
        sys.exit(1)

    try:
        user_id = cl.user_id_from_username(username)
        medias = cl.user_medias(user_id, amount=limit)
    except Exception as e:
        print(f"Scrape failed: {str(e)}", file=sys.stderr)
        sys.exit(1)

    posts = []
    for m in medias[:limit]:
        media_urls = []
        media_type = "image"

        if m.media_type == 8 and m.resources:
            media_type = "carousel"
            for r in m.resources:
                if r.video_url:
                    media_urls.append(str(r.video_url))
                elif r.thumbnail_url:
                    media_urls.append(str(r.thumbnail_url))
        elif m.media_type == 2 and m.video_url:
            media_type = "video"
            media_urls.append(str(m.video_url))
        else:
            if m.thumbnail_url:
                media_urls.append(str(m.thumbnail_url))

        posts.append({
            "id": m.code or str(m.pk),
            "type": media_type,
            "mediaUrls": media_urls,
            "caption": m.caption_text or "",
            "timestamp": m.taken_at.isoformat() if m.taken_at else None,
            "thumbnailUrl": str(m.thumbnail_url) if m.thumbnail_url else None,
        })

    print(json.dumps(posts))


if __name__ == "__main__":
    main()
