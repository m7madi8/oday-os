# ODAY OS — Railway app image (PHP 8.3 + Nginx + Supervisor + Chromium, ~1 GB RAM target)
FROM php:8.3-fpm-bookworm

ENV DEBIAN_FRONTEND=noninteractive \
    SNAPPDF_CHROMIUM_PATH=/usr/bin/chromium \
    CHROME_CONFIG_HOME=/tmp/chromium-oday

# System libs only for extensions not bundled in the official php image.
# Core/xml/json/dom/libxml/simplexml/openssl/pcntl/xmlreader/xmlwriter are already in php:8.3-fpm.
RUN apt-get update && apt-get install -y --no-install-recommends \
    nginx supervisor chromium \
    libcurl4-openssl-dev \
    libzip-dev \
    libpng-dev libfreetype6-dev libjpeg62-turbo-dev \
    libicu-dev libonig-dev \
    git unzip ca-certificates \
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
    && curl -sS https://getcomposer.org/installer | php -- --install-dir=/usr/local/bin --filename=composer

WORKDIR /var/www/html

ENV COMPOSER_ALLOW_SUPERUSER=1 \
    COMPOSER_MEMORY_LIMIT=512M

COPY composer.json composer.lock ./
RUN composer install --no-dev --no-interaction --optimize-autoloader --no-scripts --no-autoloader

COPY . .

RUN composer install --no-dev --no-interaction --optimize-autoloader --no-scripts \
    && composer dump-autoload --optimize \
    && composer check-platform-reqs --no-dev --no-interaction \
    && rm -rf /root/.composer

RUN cp deploy/railway/nginx/oday.conf /etc/nginx/sites-available/default \
    && cp deploy/railway/php/99-oday.ini /usr/local/etc/php/conf.d/99-oday.ini \
    && cp deploy/railway/php/oday-fpm.conf /usr/local/etc/php-fpm.d/zz-oday.conf \
    && cp deploy/railway/supervisor/oday.conf /etc/supervisor/conf.d/oday.conf

RUN chmod +x deploy/railway/init-storage.sh deploy/railway/start.sh \
    deploy/railway/docker/verify-php-extensions.sh \
    && mkdir -p /var/log/supervisor /run/php \
    && chown -R www-data:www-data storage bootstrap/cache

EXPOSE 8080

CMD ["/var/www/html/deploy/railway/start.sh"]