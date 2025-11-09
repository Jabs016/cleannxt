const fs = require('fs');
const path = require('path');

// HTML files to convert (excluding login which is already done)
const htmlFiles = [
  'signup.html',
  'user_home.html',
  'user_booking.html',
  'user_reservation_history.html',
  'user_profile.html',
  'admin_dashboard.html',
  'admin_customer_list.html',
  'admin_reservation_list.html',
  'admin_edit_services.html',
  'admin_analytics.html',
  'admin_promos.html',
  'admin_profile.html'
];

function extractStyleAndConvert(filename) {
  const htmlPath = path.join(__dirname, filename);
  const htmlContent = fs.readFileSync(htmlPath, 'utf8');
  
  // Extract style content
  const styleMatch = htmlContent.match(/<style>([\s\S]*?)<\/style>/);
  if (!styleMatch) {
    console.log(`No style found in ${filename}`);
    return;
  }
  
  const cssContent = styleMatch[1].trim();
  const cssFilename = filename.replace('.html', '.css');
  const cssPath = path.join(__dirname, 'public', 'css', cssFilename);
  
  // Write CSS file
  fs.writeFileSync(cssPath, cssContent);
  console.log(`Created: ${cssPath}`);
  
  // Create EJS content - replace style tag with link and update paths
  let ejsContent = htmlContent
    .replace(/<style>[\s\S]*?<\/style>/, `<link rel="stylesheet" href="/css/${cssFilename}">`)
    .replace(/src="([^"]+)"/g, (match, src) => {
      // Don't modify external URLs
      if (src.startsWith('http') || src.startsWith('//')) {
        return match;
      }
      // Add leading slash for local resources
      return `src="/${src}"`;
    })
    .replace(/href="([^"]+\.html)"/g, (match, href) => {
      // Convert HTML links to EJS routes
      return `href="/${href.replace('.html', '')}"`;
    });
  
  const ejsFilename = filename.replace('.html', '.ejs');
  const ejsPath = path.join(__dirname, 'views', ejsFilename);
  
  // Write EJS file
  fs.writeFileSync(ejsPath, ejsContent);
  console.log(`Created: ${ejsPath}`);
}

// Process all files
htmlFiles.forEach(file => {
  try {
    extractStyleAndConvert(file);
  } catch (error) {
    console.error(`Error processing ${file}:`, error.message);
  }
});

console.log('\nConversion complete!');
