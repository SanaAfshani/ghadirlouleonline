# سرویس جدای رانفلر «catalogproxy» برای catalog.ghadirlouleonline.ir (توضیح در default.conf).
# جدا از سایت مستقر می‌شود: این سه فایل را zip کنید و در صفحه سرویس catalogproxy (استقرار جدید ← Drag & Drop) بگذارید.
FROM nginx:1.27-alpine
COPY default.conf s3-proxy.inc /etc/nginx/conf.d/
EXPOSE 80
