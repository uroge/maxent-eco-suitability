local payload = redis.call('GET', KEYS[1])
if not payload then
  return { 'missing' }
end

local analysis = cjson.decode(payload)
if analysis.ownerId ~= ARGV[1] then
  return { 'missing' }
end

if analysis.status == 'expired' then
  return { 'invalid', analysis.status }
end

analysis.displayName = ARGV[2]
analysis.updatedAt = ARGV[3]
redis.call('SET', KEYS[1], cjson.encode(analysis), 'KEEPTTL')
return { 'updated', cjson.encode(analysis) }
