# ODAY OS — Railway app image (PHP 8.3 + Nginx + Supervisor + Chromium, ~1 GB RAM target)
FROM composer:2 AS composer-bin

FROM php:8.3-fpm-bookworm AS php-base
COPY --from=composer-bin /usr/bin/composer /usr/local/bin/composer

SHELL ["/bin/bash", "-o", "pipefail", "-c"]

ENV DEBIAN_FRONTEND=noninteractive \
    SNAPPDF_CHROMIUM_PATH=/usr/bin/chromium \
    CHROME_CONFIG_HOME=/tmp/chromium-oday \
    COMPOSER_CAFILE=/etc/ssl/certs/ca-certificates.crt \
    SSL_CERT_FILE=/etc/ssl/certs/ca-certificates.crt \
    CURL_CA_BUNDLE=/etc/ssl/certs/ca-certificates.crt

# System libs only for extensions not bundled in the official php image.
RUN apt-get update && apt-get install -y --no-install-recommends \
    nginx supervisor chromium \
    libcurl4-openssl-dev \
    libzip-dev \
    libpng-dev libfreetype6-dev libjpeg62-turbo-dev \
    libicu-dev libonig-dev \
    git unzip rsync ca-certificates \
    && docker-php-ext-configure gd --with-freetype --with-jpeg \
    && docker-php-ext-install -j"$(nproc)" \
      bcmath \
      curl \
      gd \
      intl \
      mbstring \
      pdo_mysql \
      zip \
    && rm -rf /var/lib/apt/lists/* \
    && update-ca-certificates \
    && composer --version

WORKDIR /var/www/html

ENV COMPOSER_ALLOW_SUPERUSER=1 \
    COMPOSER_MEMORY_LIMIT=512M

# Production image (last stage = Railway default). Linux system CA only — never Windows paths.
FROM php-base AS railway-app
COPY deploy/railway/php/99-oday.ini /usr/local/etc/php/conf.d/99-oday.ini
RUN test -s /etc/ssl/certs/ca-certificates.crt \
    && composer config --global cafile /etc/ssl/certs/ca-certificates.crt
COPY composer.json composer.lock ./
COPY . .
RUN export COMPOSER_CAFILE=/etc/ssl/certs/ca-certificates.crt \
    && export SSL_CERT_FILE=/etc/ssl/certs/ca-certificates.crt \
    && export CURL_CA_BUNDLE=/etc/ssl/certs/ca-certificates.crt \
    && rm -f bootstrap/cache/packages.php bootstrap/cache/services.php bootstrap/cache/modules.php \
    && composer install --no-dev --no-interaction --optimize-autoloader --no-scripts --no-security-blocking \
    && composer dump-autoload --optimize --no-scripts \
    && composer check-platform-reqs --no-dev --no-interaction \
    && rm -rf /root/.composer
RUN cp deploy/railway/nginx/oday.conf /etc/nginx/sites-available/default \
    && cp deploy/railway/php/oday-fpm.conf /usr/local/etc/php-fpm.d/zz-oday.conf \
    && cp deploy/railway/supervisor/oday.conf /etc/supervisor/conf.d/oday.conf
RUN chmod +x deploy/railway/init-storage.sh deploy/railway/start.sh \
    deploy/railway/docker/verify-php-extensions.sh \
    && mkdir -p /var/log/supervisor /run/php storage/framework/{cache,sessions,views} bootstrap/cache \
    && chown -R www-data:www-data storage bootstrap/cache
EXPOSE 8080
CMD ["/var/www/html/deploy/railway/start.sh"]