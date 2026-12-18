-- Update only the original lab labels. Leave custom defaults and edits alone.
UPDATE site_fields SET default_value='Email address'
WHERE site_id='off-route-presents/react-refactor'
  AND field_key='homepage.newsletter.placeholder' AND default_value='Preview only';
UPDATE site_fields SET default_value='You’re on the list!'
WHERE site_id='off-route-presents/react-refactor'
  AND field_key='homepage.newsletter.success' AND default_value='Preview only. No address was submitted.';
