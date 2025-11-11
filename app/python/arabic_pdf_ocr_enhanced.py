#!/usr/bin/env python3
"""
Enhanced Arabic OCR Script with Post-Processing
Supports both PDF (multi-page) and single image files (PNG/JPG/JPEG).
For PDFs it converts pages to images via poppler. For images it OCRs directly.
Applies post-processing to clean up common OCR issues in Arabic.
"""

import os
import sys
import re
import unicodedata
from pathlib import Path
import argparse
import pytesseract
from pdf2image import convert_from_path
from PIL import Image

def setup_tesseract(quiet=False, tesseract_path: str | None = None):
    """
    Setup Tesseract path for Windows.
    Adjust this path if Tesseract is installed in a different location.
    """
    # If explicit path is provided, use it
    if tesseract_path and os.path.exists(tesseract_path):
        pytesseract.pytesseract.tesseract_cmd = tesseract_path
        if not quiet:
            print(f"✓ Using Tesseract at: {tesseract_path}")
        return True

    # Common Tesseract installation paths on Windows
    possible_paths = [
        r"C:\\Program Files\\Tesseract-OCR\\tesseract.exe",
        r"C:\\Program Files (x86)\\Tesseract-OCR\\tesseract.exe",
        r"C:\\Users\\pc\\AppData\\Local\\Programs\\Tesseract-OCR\\tesseract.exe"
    ]
    
    for path in possible_paths:
        if os.path.exists(path):
            pytesseract.pytesseract.tesseract_cmd = path
            if not quiet:
                print(f"✓ Found Tesseract at: {path}")
            return True
    
    # If not found in common paths, try to use from PATH
    try:
        pytesseract.get_tesseract_version()
        if not quiet:
            print("✓ Using Tesseract from system PATH")
        return True
    except:
        if not quiet:
            print("❌ Tesseract not found. Please install Tesseract or update the path in the script.")
        return False

def setup_poppler(quiet=False):
    """
    Download and setup Poppler binaries if not available.
    """
    # Check for different possible Poppler paths
    possible_paths = [
        Path("poppler") / "Library" / "bin",
        Path("poppler-23.08.0") / "Library" / "bin",
        Path("Release-23.08.0-0") / "poppler-23.08.0" / "Library" / "bin"
    ]
    
    for poppler_bin in possible_paths:
        if poppler_bin.exists():
            if not quiet:
                print(f"✓ Found Poppler at: {poppler_bin}")
            return str(poppler_bin)
    
    if not quiet:
        print("❌ Poppler not found. Please ensure poppler-23.08.0 is extracted in the current directory.")
    return None

def check_arabic_language(quiet=False):
    """
    Check if Arabic language pack is available in Tesseract.
    """
    try:
        languages = pytesseract.get_languages()
        if 'ara' in languages:
            if not quiet:
                print("✓ Arabic language pack is available")
            return True
        else:
            if not quiet:
                print("❌ Arabic language pack not found. Available languages:", languages)
            return False
    except Exception as e:
        if not quiet:
            print(f"❌ Error checking languages: {e}")
        return False

def clean_arabic_text(text):
    """
    Clean and post-process Arabic OCR text to fix common issues.
    """
    if not text or not text.strip():
        return text
    
    # Remove U+200F (Right-to-Left Mark) and other control characters
    text = text.replace('\u200f', '')  # Right-to-Left Mark
    text = text.replace('\u200e', '')  # Left-to-Right Mark
    text = text.replace('\u202a', '')  # Left-to-Right Embedding
    text = text.replace('\u202b', '')  # Right-to-Left Embedding
    text = text.replace('\u202c', '')  # Pop Directional Formatting
    text = text.replace('\u202d', '')  # Left-to-Right Override
    text = text.replace('\u202e', '')  # Right-to-Left Override
    
    # Remove other invisible control characters
    text = ''.join(char for char in text if unicodedata.category(char) != 'Cf' or char in ['\n', '\t'])
    
    # Fix common OCR misrecognitions for English words
    # PCR and COVID-19 related terms
    text = re.sub(r'\b(?:7012|701|70012|7001|701۲|٧٠١٢)\b', 'PCR', text)
    text = re.sub(r'\b(?:2012|201|20012|2001|201۲|٢٠١٢)\b', 'PCR', text)
    text = re.sub(r'\b(?:201۹|2019|٢٠١٩)\b', '2019', text)
    text = re.sub(r'\b(?:202۰|2020|٢٠٢٠)\b', '2020', text)
    text = re.sub(r'\b(?:202۱|2021|٢٠٢١)\b', '2021', text)
    text = re.sub(r'\b(?:202۲|2022|٢٠٢٢)\b', '2022', text)
    
    # Fix COVID-19
    text = re.sub(r'\b(?:كوفيد|كورونا|كوڤيد)\s*[-–—]?\s*(?:19|١٩|۱۹)\b', 'كوفيد-19', text)
    
    # Remove repeated decorative patterns like "4 4 4" or "* * *"
    text = re.sub(r'\b(?:4\s+4\s+4|٤\s+٤\s+٤|\*\s+\*\s+\*|•\s+•\s+•)\b', '', text)
    text = re.sub(r'\b(?:4{2,}|٤{2,}|\*{2,}|•{2,})\b', '', text)
    
    # Fix common number confusions in Arabic context
    # Convert English digits that should be Arabic in Arabic text
    def fix_digits_in_arabic_context(match):
        arabic_text = match.group(1)
        digits = match.group(2)
        suffix = match.group(3)
        
        # Convert to Arabic-Indic digits if surrounded by Arabic text
        arabic_digits = digits.translate(str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩'))
        return arabic_text + arabic_digits + suffix
    
    # Apply digit conversion in Arabic context
    text = re.sub(r'([\u0600-\u06FF\s]+)([0-9]+)([\u0600-\u06FF\s]+)', fix_digits_in_arabic_context, text)
    
    # Fix common OCR errors in Arabic numerals
    text = re.sub(r'(?<![0-9])0(?![0-9])', '٠', text)
    text = re.sub(r'(?<![0-9])1(?![0-9])', '١', text)
    text = re.sub(r'(?<![0-9])2(?![0-9])', '٢', text)
    text = re.sub(r'(?<![0-9])3(?![0-9])', '٣', text)
    text = re.sub(r'(?<![0-9])4(?![0-9])', '٤', text)
    text = re.sub(r'(?<![0-9])5(?![0-9])', '٥', text)
    text = re.sub(r'(?<![0-9])6(?![0-9])', '٦', text)
    text = re.sub(r'(?<![0-9])7(?![0-9])', '٧', text)
    text = re.sub(r'(?<![0-9])8(?![0-9])', '٨', text)
    text = re.sub(r'(?<![0-9])9(?![0-9])', '٩', text)
    
    # Clean up excessive whitespace
    text = re.sub(r'\n\s*\n\s*\n+', '\n\n', text)  # Multiple line breaks
    text = re.sub(r'[ \t]+', ' ', text)  # Multiple spaces/tabs
    text = re.sub(r'^ +| +$', '', text, flags=re.MULTILINE)  # Leading/trailing spaces
    
    # Fix common punctuation issues
    text = re.sub(r'\s+([،؛؟!])', r'\1', text)  # Remove space before punctuation
    text = re.sub(r'([،؛؟!])\s*([^\s])', r'\1 \2', text)  # Add space after punctuation
    
    return text

def file_to_text(input_path, output_path=None, language='ara', poppler_path=None, quiet=False):
    """OCR a PDF (multi-page) or single image file and return cleaned text.

    Args:
        input_path (str|Path): PDF or image file path.
        output_path (str|None): Optional output file path for cleaned text.
        language (str): Tesseract language code (default 'ara').
        poppler_path (str|None): Poppler bin directory (only needed for PDFs).
        quiet (bool): Suppress progress logs if True.
    """
    p = Path(input_path)
    if not p.exists():
        if not quiet:
            print(f"❌ File not found: {p}")
        return False, ''

    ext = p.suffix.lower()
    is_pdf = ext == '.pdf'
    if output_path is None:
        output_path = p.with_suffix('.txt')

    if not quiet:
        kind = 'PDF' if is_pdf else 'Image'
        print(f"📄 Processing {kind}: {p}")
        print(f"💾 Output will be saved to: {output_path}")

    try:
        images = []
        if is_pdf:
            if not quiet:
                print('🔄 Converting PDF to images...')
            if poppler_path:
                images = convert_from_path(str(p), dpi=300, poppler_path=poppler_path)
            else:
                images = convert_from_path(str(p), dpi=300)
            if not quiet:
                print(f"✓ Converted {len(images)} pages to images")
        else:
            # Single image
            img = Image.open(str(p))
            images = [img]

        all_text = []
        for i, image in enumerate(images, 1):
            if not quiet:
                total = len(images)
                page_label = 'page' if is_pdf else 'image'
                print(f"🔍 Processing {page_label} {i}/{total}...")
            custom_config = r'--oem 3 --psm 6 -l ' + language
            try:
                text = pytesseract.image_to_string(image, config=custom_config)
                if text.strip():
                    cleaned = clean_arabic_text(text)
                    if is_pdf:
                        all_text.append(f"\n--- صفحة {i} ---\n")
                    all_text.append(cleaned)
                    if not quiet:
                        print(f"✓ Extracted and cleaned {len(cleaned.strip())} characters from {('page' if is_pdf else 'image')} {i}")
                else:
                    if not quiet:
                        print(f"⚠️ No text found on {('page' if is_pdf else 'image')} {i}")
            except Exception as e:
                if not quiet:
                    print(f"❌ Error processing {('page' if is_pdf else 'image')} {i}: {e}")
                continue

        if all_text:
            final_text = clean_arabic_text(''.join(all_text))
            if output_path:
                try:
                    with open(output_path, 'w', encoding='utf-8') as f:
                        f.write(final_text)
                except Exception as e:
                    if not quiet:
                        print(f"⚠️ Failed writing output file: {e}")
            if not quiet:
                print('✅ OCR completed successfully!')
                print(f"📊 Total characters extracted: {len(final_text)}")
                print('🧹 Text cleaned and post-processed')
                if output_path:
                    print(f"💾 Clean text saved to: {output_path}")
            return True, final_text
        else:
            if not quiet:
                print('❌ No text was extracted from the file')
            return False, ''
    except Exception as e:
        if not quiet:
            print(f"❌ Error during file processing: {e}")
        return False, ''

def main(argv=None):
    """
    Main function to run the enhanced OCR process.
    """
    parser = argparse.ArgumentParser(description="Arabic OCR (PDF or image) with post-processing")
    parser.add_argument('-i', '--input', dest='input_path', help='Path to input PDF or image file')
    parser.add_argument('-o', '--output', dest='output_path', default=None, help='Path to output text file (optional)')
    parser.add_argument('--stdout', action='store_true', help='Print extracted text to stdout (no extra logs)')
    parser.add_argument('--lang', default='ara', help='Tesseract language code (default: ara)')
    parser.add_argument('--poppler-path', dest='poppler_path', default=None, help='Path to poppler bin directory (optional)')
    parser.add_argument('--tesseract-path', dest='tesseract_path', default=None, help='Path to tesseract.exe (optional)')
    args = parser.parse_args(argv)

    quiet = bool(args.stdout)

    if not quiet:
        print("🚀 Enhanced Arabic PDF OCR Script with Post-Processing")
        print("=" * 60)

    # Setup Tesseract
    if not setup_tesseract(quiet=quiet, tesseract_path=args.tesseract_path):
        return 1

    # Setup Poppler
    poppler_path = args.poppler_path or setup_poppler(quiet=quiet)

    # Check Arabic language availability
    if not check_arabic_language(quiet=quiet):
        return 1

    # Determine input file (PDF or image)
    input_file = args.input_path or "source.pdf"
    if not os.path.exists(input_file):
        if not quiet:
            print(f"❌ File '{input_file}' not found")
        return 1

    # Output path default
    output_file = args.output_path
    if not output_file and not args.stdout:
        base = os.path.splitext(input_file)[0]
        output_file = f"{base}_clean.txt"

    # Process
    success, text = file_to_text(input_file, output_file, language=args.lang, poppler_path=poppler_path, quiet=quiet)

    if args.stdout:
        # Only the extracted text to stdout; logs already suppressed
        if success and text:
            try:
                sys.stdout.write(text)
                sys.stdout.flush()
                return 0
            except Exception:
                return 1
        return 1
    else:
        if success:
            if not quiet:
                print("\n🎉 Enhanced OCR process completed successfully!")
                print("🧹 Text has been cleaned of control characters and common OCR errors")
                if output_file:
                    print(f"📖 You can now open '{output_file}' to view the cleaned Arabic text.")
                print("\n📋 Post-processing applied:")
                print("   ✓ Removed U+200F and other control characters")
                print("   ✓ Fixed PCR/COVID-19 term recognition")
                print("   ✓ Cleaned decorative patterns (4 4 4, etc.)")
                print("   ✓ Improved Arabic number formatting")
                print("   ✓ Fixed punctuation spacing")
            return 0
        else:
            if not quiet:
                print("\n❌ Enhanced OCR process failed. Please check the error messages above.")
            return 1

if __name__ == "__main__":
    sys.exit(main())
