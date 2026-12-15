#!/usr/bin/env ruby
# frozen_string_literal: true

require 'pathname'

ROOT = Pathname(__dir__).join('..').realpath
SOURCE_FILES = Dir[
  ROOT.join('*.html').to_s,
  ROOT.join('wagers/*.html').to_s,
  ROOT.join('solfege-flight/*.html').to_s
].sort.freeze
PUBLISHED_DOCS = %w[
  ledger_invites.txt
  solfege-flight/README.html
].freeze
EXPECTED_OUTPUTS = %w[
  assets/css/new-style.css
  assets/fonts/Manrope-Variable.woff2
  assets/fonts/Syne-Variable.woff2
  assets/js/site.js
].freeze
SKIP_PREFIXES = %w[http:// https:// mailto: tel: javascript: #].freeze
ASSET_PREFIXES = %w[/assets/ /files/ /images/ /favicon.svg].freeze

def skip_url?(url)
  url.include?('{{') || url.include?('{%') || SKIP_PREFIXES.any? { |prefix| url.start_with?(prefix) }
end

def route_like?(url)
  url.start_with?('/') && !ASSET_PREFIXES.any? { |prefix| url.start_with?(prefix) } && File.extname(url).empty?
end

def normalize_path(file_path, raw_url)
  return nil if raw_url.nil? || raw_url.empty? || skip_url?(raw_url) || route_like?(raw_url)

  if raw_url.start_with?('/')
    ROOT.join(raw_url.delete_prefix('/'))
  else
    file_path.dirname.join(raw_url).cleanpath
  end
end

missing = []

SOURCE_FILES.each do |file_name|
  file_path = Pathname(file_name)
  content = file_path.read
  matches = content.scan(/(?:href|src)=["']\{\{\s*'([^']+)'\s*\|\s*relative_url\s*\}\}["']|(?:href|src)=["']([^"']+)["']/)

  matches.each do |liquid_url, literal_url|
    raw_url = liquid_url || literal_url
    target = normalize_path(file_path, raw_url)
    next unless target

    missing << "#{file_path.relative_path_from(ROOT)} -> #{raw_url}" unless target.exist?
  end
end

published_docs = PUBLISHED_DOCS.select { |path| ROOT.join('_site', path).exist? }
missing_outputs = EXPECTED_OUTPUTS.reject { |path| ROOT.join('_site', path).exist? }
external_loads = []
ROOT.glob('_site/**/*.html').each do |page|
  html = page.read
  if html.match?(%r{<(?:script|iframe|img)\b[^>]*\ssrc=["'](?:https?:)?//|fonts\.googleapis\.com|clarity\.ms/|umami\.is/}i)
    external_loads << page.relative_path_from(ROOT)
  end
  html.scan(%r{src="(/images/video-posters/[^"]+)"}) do |(poster)|
    missing << "#{page.relative_path_from(ROOT)} -> #{poster}" unless ROOT.join('_site', poster.delete_prefix('/')).file?
  end
end

if missing.any? || published_docs.any? || missing_outputs.any? || external_loads.any?
  warn 'Site validation failed.'
  missing.each { |entry| warn "Missing local reference: #{entry}" }
  published_docs.each { |entry| warn "Unexpected published internal doc: _site/#{entry}" }
  missing_outputs.each { |entry| warn "Missing expected built asset: _site/#{entry}" }
  external_loads.each { |path| warn "Automatic third-party load: #{path}" }
  exit 1
end

puts 'Site validation passed.'
