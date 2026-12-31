/**
 * @typedef {object} GithubAsset
 * @property {string} name
 * @property {string} browser_download_url
 * @property {number} size
 * @property {string} [state]
 */

/**
 * @typedef {object} GithubRelease
 * @property {string} tag_name
 * @property {string} [name]
 * @property {boolean} draft
 * @property {boolean} prerelease
 * @property {string} [published_at]
 * @property {string} [created_at]
 * @property {string} html_url
 * @property {GithubAsset[]} [assets]
 */

/**
 * @typedef {object} WindowsRelease
 * @property {string} version
 * @property {string} tag
 * @property {string} fileName
 * @property {string} downloadUrl
 * @property {number} sizeBytes
 * @property {'x64'} architecture
 * @property {string} [publishedAt]
 * @property {string} [releasePageUrl]
 */

/**
 * @typedef {object} AndroidRelease
 * @property {string} version
 * @property {number} [versionCode]
 * @property {string} tag
 * @property {string} fileName
 * @property {string} downloadUrl
 * @property {number} sizeBytes
 * @property {string} [sha256]
 * @property {string} [publishedAt]
 * @property {string} [releasePageUrl]
 */

/**
 * @typedef {object} WebRelease
 * @property {string} url
 */

/**
 * @typedef {object} ReleaseManifest
 * @property {string} fetchedAt
 * @property {'github' | 'fallback'} source
 * @property {object} platforms
 * @property {WindowsRelease | null} platforms.windows
 * @property {AndroidRelease | null} platforms.android
 * @property {WebRelease} platforms.web
 */

export {};