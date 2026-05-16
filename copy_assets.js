const fs = require('fs');
const path = require('path');

const sourceDir = '/Users/pradeepbiswas/Projects/MITWPU_Group2_PCOS_App';
const targetDir = '/Users/pradeepbiswas/Projects/Adira-android/src/assets/images';

fs.mkdirSync(targetDir, { recursive: true });

function processDir(dir) {
    const items = fs.readdirSync(dir);
    for (const item of items) {
        const fullPath = path.join(dir, item);
        const stat = fs.statSync(fullPath);
        if (stat.isDirectory()) {
            processDir(fullPath);
        } else if (/\.(png|gif|jpe?g)$/i.test(item)) {
            if (dir.endsWith('.imageset')) {
                const parentName = path.basename(dir, '.imageset');
                const ext = path.extname(item).toLowerCase();
                const newName = parentName + ext;
                fs.copyFileSync(fullPath, path.join(targetDir, newName));
            }
        }
    }
}

const dirs = [
    path.join(sourceDir, 'PCOS_App/Assets.xcassets'),
    path.join(sourceDir, 'PCOS_App/Home/SymptomIconsAssets.xcassets')
];

dirs.forEach(d => {
    if (fs.existsSync(d)) {
        console.log('Processing:', d);
        processDir(d);
    }
});
console.log('Done copying assets.');
