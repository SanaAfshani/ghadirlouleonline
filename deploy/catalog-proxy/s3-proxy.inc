# تنظیمات مشترک پراکسی به فضای ابری (default.conf)
proxy_http_version 1.1;
proxy_set_header Host $s3;
proxy_set_header Connection "";
proxy_set_header Authorization "";
proxy_set_header Cookie "";
proxy_ssl_server_name on;
proxy_ssl_name $s3;
# گواهی فضای ابری بررسی می‌شود (بسته ca-certificates در خود تصویر nginx:alpine هست)
proxy_ssl_verify on;
proxy_ssl_verify_depth 3;
proxy_ssl_trusted_certificate /etc/ssl/certs/ca-certificates.crt;

# هدرهای داخلی Ceph بیرون نمی‌روند
proxy_hide_header x-amz-request-id;
proxy_hide_header x-amz-id-2;
proxy_hide_header x-amz-version-id;
proxy_hide_header x-amz-storage-class;
proxy_hide_header x-amz-delete-marker;
proxy_hide_header x-rgw-object-type;
proxy_hide_header Set-Cookie;
proxy_hide_header Cache-Control;
add_header Cache-Control $mirror_cache always;
add_header X-Content-Type-Options nosniff always;
