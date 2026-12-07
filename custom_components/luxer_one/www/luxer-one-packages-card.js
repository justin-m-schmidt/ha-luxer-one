/*
 * Luxer One packages card for Home Assistant.
 *
 * Shows each waiting package's access code and locker QR code, one package at a
 * time, in the same design as the locker codes page the TRMNL screen links to.
 * Served by the Luxer One integration; use it as  type: custom:luxer-one-packages-card
 *
 * QR codes are drawn with qrcode-generator by Kazuhiko Arase (MIT), included below.
 */
//---------------------------------------------------------------------
//
// QR Code Generator for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//  http://www.opensource.org/licenses/mit-license.php
//
// The word 'QR Code' is registered trademark of
// DENSO WAVE INCORPORATED
//  http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------

var qrcode = function() {

  //---------------------------------------------------------------------
  // qrcode
  //---------------------------------------------------------------------

  /**
   * qrcode
   * @param typeNumber 1 to 40
   * @param errorCorrectionLevel 'L','M','Q','H'
   */
  var qrcode = function(typeNumber, errorCorrectionLevel) {

    var PAD0 = 0xEC;
    var PAD1 = 0x11;

    var _typeNumber = typeNumber;
    var _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
    var _modules = null;
    var _moduleCount = 0;
    var _dataCache = null;
    var _dataList = [];

    var _this = {};

    var makeImpl = function(test, maskPattern) {

      _moduleCount = _typeNumber * 4 + 17;
      _modules = function(moduleCount) {
        var modules = new Array(moduleCount);
        for (var row = 0; row < moduleCount; row += 1) {
          modules[row] = new Array(moduleCount);
          for (var col = 0; col < moduleCount; col += 1) {
            modules[row][col] = null;
          }
        }
        return modules;
      }(_moduleCount);

      setupPositionProbePattern(0, 0);
      setupPositionProbePattern(_moduleCount - 7, 0);
      setupPositionProbePattern(0, _moduleCount - 7);
      setupPositionAdjustPattern();
      setupTimingPattern();
      setupTypeInfo(test, maskPattern);

      if (_typeNumber >= 7) {
        setupTypeNumber(test);
      }

      if (_dataCache == null) {
        _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
      }

      mapData(_dataCache, maskPattern);
    };

    var setupPositionProbePattern = function(row, col) {

      for (var r = -1; r <= 7; r += 1) {

        if (row + r <= -1 || _moduleCount <= row + r) continue;

        for (var c = -1; c <= 7; c += 1) {

          if (col + c <= -1 || _moduleCount <= col + c) continue;

          if ( (0 <= r && r <= 6 && (c == 0 || c == 6) )
              || (0 <= c && c <= 6 && (r == 0 || r == 6) )
              || (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
            _modules[row + r][col + c] = true;
          } else {
            _modules[row + r][col + c] = false;
          }
        }
      }
    };

    var getBestMaskPattern = function() {

      var minLostPoint = 0;
      var pattern = 0;

      for (var i = 0; i < 8; i += 1) {

        makeImpl(true, i);

        var lostPoint = QRUtil.getLostPoint(_this);

        if (i == 0 || minLostPoint > lostPoint) {
          minLostPoint = lostPoint;
          pattern = i;
        }
      }

      return pattern;
    };

    var setupTimingPattern = function() {

      for (var r = 8; r < _moduleCount - 8; r += 1) {
        if (_modules[r][6] != null) {
          continue;
        }
        _modules[r][6] = (r % 2 == 0);
      }

      for (var c = 8; c < _moduleCount - 8; c += 1) {
        if (_modules[6][c] != null) {
          continue;
        }
        _modules[6][c] = (c % 2 == 0);
      }
    };

    var setupPositionAdjustPattern = function() {

      var pos = QRUtil.getPatternPosition(_typeNumber);

      for (var i = 0; i < pos.length; i += 1) {

        for (var j = 0; j < pos.length; j += 1) {

          var row = pos[i];
          var col = pos[j];

          if (_modules[row][col] != null) {
            continue;
          }

          for (var r = -2; r <= 2; r += 1) {

            for (var c = -2; c <= 2; c += 1) {

              if (r == -2 || r == 2 || c == -2 || c == 2
                  || (r == 0 && c == 0) ) {
                _modules[row + r][col + c] = true;
              } else {
                _modules[row + r][col + c] = false;
              }
            }
          }
        }
      }
    };

    var setupTypeNumber = function(test) {

      var bits = QRUtil.getBCHTypeNumber(_typeNumber);

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
      }

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
      }
    };

    var setupTypeInfo = function(test, maskPattern) {

      var data = (_errorCorrectionLevel << 3) | maskPattern;
      var bits = QRUtil.getBCHTypeInfo(data);

      // vertical
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 6) {
          _modules[i][8] = mod;
        } else if (i < 8) {
          _modules[i + 1][8] = mod;
        } else {
          _modules[_moduleCount - 15 + i][8] = mod;
        }
      }

      // horizontal
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 8) {
          _modules[8][_moduleCount - i - 1] = mod;
        } else if (i < 9) {
          _modules[8][15 - i - 1 + 1] = mod;
        } else {
          _modules[8][15 - i - 1] = mod;
        }
      }

      // fixed module
      _modules[_moduleCount - 8][8] = (!test);
    };

    var mapData = function(data, maskPattern) {

      var inc = -1;
      var row = _moduleCount - 1;
      var bitIndex = 7;
      var byteIndex = 0;
      var maskFunc = QRUtil.getMaskFunction(maskPattern);

      for (var col = _moduleCount - 1; col > 0; col -= 2) {

        if (col == 6) col -= 1;

        while (true) {

          for (var c = 0; c < 2; c += 1) {

            if (_modules[row][col - c] == null) {

              var dark = false;

              if (byteIndex < data.length) {
                dark = ( ( (data[byteIndex] >>> bitIndex) & 1) == 1);
              }

              var mask = maskFunc(row, col - c);

              if (mask) {
                dark = !dark;
              }

              _modules[row][col - c] = dark;
              bitIndex -= 1;

              if (bitIndex == -1) {
                byteIndex += 1;
                bitIndex = 7;
              }
            }
          }

          row += inc;

          if (row < 0 || _moduleCount <= row) {
            row -= inc;
            inc = -inc;
            break;
          }
        }
      }
    };

    var createBytes = function(buffer, rsBlocks) {

      var offset = 0;

      var maxDcCount = 0;
      var maxEcCount = 0;

      var dcdata = new Array(rsBlocks.length);
      var ecdata = new Array(rsBlocks.length);

      for (var r = 0; r < rsBlocks.length; r += 1) {

        var dcCount = rsBlocks[r].dataCount;
        var ecCount = rsBlocks[r].totalCount - dcCount;

        maxDcCount = Math.max(maxDcCount, dcCount);
        maxEcCount = Math.max(maxEcCount, ecCount);

        dcdata[r] = new Array(dcCount);

        for (var i = 0; i < dcdata[r].length; i += 1) {
          dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];
        }
        offset += dcCount;

        var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
        var rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);

        var modPoly = rawPoly.mod(rsPoly);
        ecdata[r] = new Array(rsPoly.getLength() - 1);
        for (var i = 0; i < ecdata[r].length; i += 1) {
          var modIndex = i + modPoly.getLength() - ecdata[r].length;
          ecdata[r][i] = (modIndex >= 0)? modPoly.getAt(modIndex) : 0;
        }
      }

      var totalCodeCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalCodeCount += rsBlocks[i].totalCount;
      }

      var data = new Array(totalCodeCount);
      var index = 0;

      for (var i = 0; i < maxDcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < dcdata[r].length) {
            data[index] = dcdata[r][i];
            index += 1;
          }
        }
      }

      for (var i = 0; i < maxEcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < ecdata[r].length) {
            data[index] = ecdata[r][i];
            index += 1;
          }
        }
      }

      return data;
    };

    var createData = function(typeNumber, errorCorrectionLevel, dataList) {

      var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);

      var buffer = qrBitBuffer();

      for (var i = 0; i < dataList.length; i += 1) {
        var data = dataList[i];
        buffer.put(data.getMode(), 4);
        buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
        data.write(buffer);
      }

      // calc num max data.
      var totalDataCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalDataCount += rsBlocks[i].dataCount;
      }

      if (buffer.getLengthInBits() > totalDataCount * 8) {
        throw 'code length overflow. ('
          + buffer.getLengthInBits()
          + '>'
          + totalDataCount * 8
          + ')';
      }

      // end code
      if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
        buffer.put(0, 4);
      }

      // padding
      while (buffer.getLengthInBits() % 8 != 0) {
        buffer.putBit(false);
      }

      // padding
      while (true) {

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD0, 8);

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD1, 8);
      }

      return createBytes(buffer, rsBlocks);
    };

    _this.addData = function(data, mode) {

      mode = mode || 'Byte';

      var newData = null;

      switch(mode) {
      case 'Numeric' :
        newData = qrNumber(data);
        break;
      case 'Alphanumeric' :
        newData = qrAlphaNum(data);
        break;
      case 'Byte' :
        newData = qr8BitByte(data);
        break;
      case 'Kanji' :
        newData = qrKanji(data);
        break;
      default :
        throw 'mode:' + mode;
      }

      _dataList.push(newData);
      _dataCache = null;
    };

    _this.isDark = function(row, col) {
      if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
        throw row + ',' + col;
      }
      return _modules[row][col];
    };

    _this.getModuleCount = function() {
      return _moduleCount;
    };

    _this.make = function() {
      if (_typeNumber < 1) {
        var typeNumber = 1;

        for (; typeNumber < 40; typeNumber++) {
          var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);
          var buffer = qrBitBuffer();

          for (var i = 0; i < _dataList.length; i++) {
            var data = _dataList[i];
            buffer.put(data.getMode(), 4);
            buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
            data.write(buffer);
          }

          var totalDataCount = 0;
          for (var i = 0; i < rsBlocks.length; i++) {
            totalDataCount += rsBlocks[i].dataCount;
          }

          if (buffer.getLengthInBits() <= totalDataCount * 8) {
            break;
          }
        }

        _typeNumber = typeNumber;
      }

      makeImpl(false, getBestMaskPattern() );
    };

    _this.createTableTag = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var qrHtml = '';

      qrHtml += '<table style="';
      qrHtml += ' border-width: 0px; border-style: none;';
      qrHtml += ' border-collapse: collapse;';
      qrHtml += ' padding: 0px; margin: ' + margin + 'px;';
      qrHtml += '">';
      qrHtml += '<tbody>';

      for (var r = 0; r < _this.getModuleCount(); r += 1) {

        qrHtml += '<tr>';

        for (var c = 0; c < _this.getModuleCount(); c += 1) {
          qrHtml += '<td style="';
          qrHtml += ' border-width: 0px; border-style: none;';
          qrHtml += ' border-collapse: collapse;';
          qrHtml += ' padding: 0px; margin: 0px;';
          qrHtml += ' width: ' + cellSize + 'px;';
          qrHtml += ' height: ' + cellSize + 'px;';
          qrHtml += ' background-color: ';
          qrHtml += _this.isDark(r, c)? '#000000' : '#ffffff';
          qrHtml += ';';
          qrHtml += '"/>';
        }

        qrHtml += '</tr>';
      }

      qrHtml += '</tbody>';
      qrHtml += '</table>';

      return qrHtml;
    };

    _this.createSvgTag = function(cellSize, margin, alt, title) {

      var opts = {};
      if (typeof arguments[0] == 'object') {
        // Called by options.
        opts = arguments[0];
        // overwrite cellSize and margin.
        cellSize = opts.cellSize;
        margin = opts.margin;
        alt = opts.alt;
        title = opts.title;
      }

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      // Compose alt property surrogate
      alt = (typeof alt === 'string') ? {text: alt} : alt || {};
      alt.text = alt.text || null;
      alt.id = (alt.text) ? alt.id || 'qrcode-description' : null;

      // Compose title property surrogate
      title = (typeof title === 'string') ? {text: title} : title || {};
      title.text = title.text || null;
      title.id = (title.text) ? title.id || 'qrcode-title' : null;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var c, mc, r, mr, qrSvg='', rect;

      rect = 'l' + cellSize + ',0 0,' + cellSize +
        ' -' + cellSize + ',0 0,-' + cellSize + 'z ';

      qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
      qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : '';
      qrSvg += ' viewBox="0 0 ' + size + ' ' + size + '" ';
      qrSvg += ' preserveAspectRatio="xMinYMin meet"';
      qrSvg += (title.text || alt.text) ? ' role="img" aria-labelledby="' +
          escapeXml([title.id, alt.id].join(' ').trim() ) + '"' : '';
      qrSvg += '>';
      qrSvg += (title.text) ? '<title id="' + escapeXml(title.id) + '">' +
          escapeXml(title.text) + '</title>' : '';
      qrSvg += (alt.text) ? '<description id="' + escapeXml(alt.id) + '">' +
          escapeXml(alt.text) + '</description>' : '';
      qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
      qrSvg += '<path d="';

      for (r = 0; r < _this.getModuleCount(); r += 1) {
        mr = r * cellSize + margin;
        for (c = 0; c < _this.getModuleCount(); c += 1) {
          if (_this.isDark(r, c) ) {
            mc = c*cellSize+margin;
            qrSvg += 'M' + mc + ',' + mr + rect;
          }
        }
      }

      qrSvg += '" stroke="transparent" fill="black"/>';
      qrSvg += '</svg>';

      return qrSvg;
    };

    _this.createDataURL = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      return createDataURL(size, size, function(x, y) {
        if (min <= x && x < max && min <= y && y < max) {
          var c = Math.floor( (x - min) / cellSize);
          var r = Math.floor( (y - min) / cellSize);
          return _this.isDark(r, c)? 0 : 1;
        } else {
          return 1;
        }
      } );
    };

    _this.createImgTag = function(cellSize, margin, alt) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;

      var img = '';
      img += '<img';
      img += '\u0020src="';
      img += _this.createDataURL(cellSize, margin);
      img += '"';
      img += '\u0020width="';
      img += size;
      img += '"';
      img += '\u0020height="';
      img += size;
      img += '"';
      if (alt) {
        img += '\u0020alt="';
        img += escapeXml(alt);
        img += '"';
      }
      img += '/>';

      return img;
    };

    var escapeXml = function(s) {
      var escaped = '';
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charAt(i);
        switch(c) {
        case '<': escaped += '&lt;'; break;
        case '>': escaped += '&gt;'; break;
        case '&': escaped += '&amp;'; break;
        case '"': escaped += '&quot;'; break;
        default : escaped += c; break;
        }
      }
      return escaped;
    };

    var _createHalfASCII = function(margin) {
      var cellSize = 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r1, r2, p;

      var blocks = {
        '██': '█',
        '█ ': '▀',
        ' █': '▄',
        '  ': ' '
      };

      var blocksLastLineNoMargin = {
        '██': '▀',
        '█ ': '▀',
        ' █': ' ',
        '  ': ' '
      };

      var ascii = '';
      for (y = 0; y < size; y += 2) {
        r1 = Math.floor((y - min) / cellSize);
        r2 = Math.floor((y + 1 - min) / cellSize);
        for (x = 0; x < size; x += 1) {
          p = '█';

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
            p = ' ';
          }

          if (min <= x && x < max && min <= y+1 && y+1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
            p += ' ';
          }
          else {
            p += '█';
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          ascii += (margin < 1 && y+1 >= max) ? blocksLastLineNoMargin[p] : blocks[p];
        }

        ascii += '\n';
      }

      if (size % 2 && margin > 0) {
        return ascii.substring(0, ascii.length - size - 1) + Array(size+1).join('▀');
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.createASCII = function(cellSize, margin) {
      cellSize = cellSize || 1;

      if (cellSize < 2) {
        return _createHalfASCII(margin);
      }

      cellSize -= 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r, p;

      var white = Array(cellSize+1).join('██');
      var black = Array(cellSize+1).join('  ');

      var ascii = '';
      var line = '';
      for (y = 0; y < size; y += 1) {
        r = Math.floor( (y - min) / cellSize);
        line = '';
        for (x = 0; x < size; x += 1) {
          p = 1;

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
            p = 0;
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          line += p ? white : black;
        }

        for (r = 0; r < cellSize; r += 1) {
          ascii += line + '\n';
        }
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.renderTo2dContext = function(context, cellSize) {
      cellSize = cellSize || 2;
      var length = _this.getModuleCount();
      for (var row = 0; row < length; row++) {
        for (var col = 0; col < length; col++) {
          context.fillStyle = _this.isDark(row, col) ? 'black' : 'white';
          context.fillRect(col * cellSize, row * cellSize, cellSize, cellSize);
        }
      }
    }

    return _this;
  };

  //---------------------------------------------------------------------
  // qrcode.stringToBytes
  //---------------------------------------------------------------------

  qrcode.stringToBytesFuncs = {
    'default' : function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        bytes.push(c & 0xff);
      }
      return bytes;
    }
  };

  qrcode.stringToBytes = qrcode.stringToBytesFuncs['default'];

  //---------------------------------------------------------------------
  // qrcode.createStringToBytes
  //---------------------------------------------------------------------

  /**
   * @param unicodeData base64 string of byte array.
   * [16bit Unicode],[16bit Bytes], ...
   * @param numChars
   */
  qrcode.createStringToBytes = function(unicodeData, numChars) {

    // create conversion map.

    var unicodeMap = function() {

      var bin = base64DecodeInputStream(unicodeData);
      var read = function() {
        var b = bin.read();
        if (b == -1) throw 'eof';
        return b;
      };

      var count = 0;
      var unicodeMap = {};
      while (true) {
        var b0 = bin.read();
        if (b0 == -1) break;
        var b1 = read();
        var b2 = read();
        var b3 = read();
        var k = String.fromCharCode( (b0 << 8) | b1);
        var v = (b2 << 8) | b3;
        unicodeMap[k] = v;
        count += 1;
      }
      if (count != numChars) {
        throw count + ' != ' + numChars;
      }

      return unicodeMap;
    }();

    var unknownChar = '?'.charCodeAt(0);

    return function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        if (c < 128) {
          bytes.push(c);
        } else {
          var b = unicodeMap[s.charAt(i)];
          if (typeof b == 'number') {
            if ( (b & 0xff) == b) {
              // 1byte
              bytes.push(b);
            } else {
              // 2bytes
              bytes.push(b >>> 8);
              bytes.push(b & 0xff);
            }
          } else {
            bytes.push(unknownChar);
          }
        }
      }
      return bytes;
    };
  };

  //---------------------------------------------------------------------
  // QRMode
  //---------------------------------------------------------------------

  var QRMode = {
    MODE_NUMBER :    1 << 0,
    MODE_ALPHA_NUM : 1 << 1,
    MODE_8BIT_BYTE : 1 << 2,
    MODE_KANJI :     1 << 3
  };

  //---------------------------------------------------------------------
  // QRErrorCorrectionLevel
  //---------------------------------------------------------------------

  var QRErrorCorrectionLevel = {
    L : 1,
    M : 0,
    Q : 3,
    H : 2
  };

  //---------------------------------------------------------------------
  // QRMaskPattern
  //---------------------------------------------------------------------

  var QRMaskPattern = {
    PATTERN000 : 0,
    PATTERN001 : 1,
    PATTERN010 : 2,
    PATTERN011 : 3,
    PATTERN100 : 4,
    PATTERN101 : 5,
    PATTERN110 : 6,
    PATTERN111 : 7
  };

  //---------------------------------------------------------------------
  // QRUtil
  //---------------------------------------------------------------------

  var QRUtil = function() {

    var PATTERN_POSITION_TABLE = [
      [],
      [6, 18],
      [6, 22],
      [6, 26],
      [6, 30],
      [6, 34],
      [6, 22, 38],
      [6, 24, 42],
      [6, 26, 46],
      [6, 28, 50],
      [6, 30, 54],
      [6, 32, 58],
      [6, 34, 62],
      [6, 26, 46, 66],
      [6, 26, 48, 70],
      [6, 26, 50, 74],
      [6, 30, 54, 78],
      [6, 30, 56, 82],
      [6, 30, 58, 86],
      [6, 34, 62, 90],
      [6, 28, 50, 72, 94],
      [6, 26, 50, 74, 98],
      [6, 30, 54, 78, 102],
      [6, 28, 54, 80, 106],
      [6, 32, 58, 84, 110],
      [6, 30, 58, 86, 114],
      [6, 34, 62, 90, 118],
      [6, 26, 50, 74, 98, 122],
      [6, 30, 54, 78, 102, 126],
      [6, 26, 52, 78, 104, 130],
      [6, 30, 56, 82, 108, 134],
      [6, 34, 60, 86, 112, 138],
      [6, 30, 58, 86, 114, 142],
      [6, 34, 62, 90, 118, 146],
      [6, 30, 54, 78, 102, 126, 150],
      [6, 24, 50, 76, 102, 128, 154],
      [6, 28, 54, 80, 106, 132, 158],
      [6, 32, 58, 84, 110, 136, 162],
      [6, 26, 54, 82, 110, 138, 166],
      [6, 30, 58, 86, 114, 142, 170]
    ];
    var G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
    var G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
    var G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

    var _this = {};

    var getBCHDigit = function(data) {
      var digit = 0;
      while (data != 0) {
        digit += 1;
        data >>>= 1;
      }
      return digit;
    };

    _this.getBCHTypeInfo = function(data) {
      var d = data << 10;
      while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
        d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15) ) );
      }
      return ( (data << 10) | d) ^ G15_MASK;
    };

    _this.getBCHTypeNumber = function(data) {
      var d = data << 12;
      while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
        d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18) ) );
      }
      return (data << 12) | d;
    };

    _this.getPatternPosition = function(typeNumber) {
      return PATTERN_POSITION_TABLE[typeNumber - 1];
    };

    _this.getMaskFunction = function(maskPattern) {

      switch (maskPattern) {

      case QRMaskPattern.PATTERN000 :
        return function(i, j) { return (i + j) % 2 == 0; };
      case QRMaskPattern.PATTERN001 :
        return function(i, j) { return i % 2 == 0; };
      case QRMaskPattern.PATTERN010 :
        return function(i, j) { return j % 3 == 0; };
      case QRMaskPattern.PATTERN011 :
        return function(i, j) { return (i + j) % 3 == 0; };
      case QRMaskPattern.PATTERN100 :
        return function(i, j) { return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 == 0; };
      case QRMaskPattern.PATTERN101 :
        return function(i, j) { return (i * j) % 2 + (i * j) % 3 == 0; };
      case QRMaskPattern.PATTERN110 :
        return function(i, j) { return ( (i * j) % 2 + (i * j) % 3) % 2 == 0; };
      case QRMaskPattern.PATTERN111 :
        return function(i, j) { return ( (i * j) % 3 + (i + j) % 2) % 2 == 0; };

      default :
        throw 'bad maskPattern:' + maskPattern;
      }
    };

    _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
      var a = qrPolynomial([1], 0);
      for (var i = 0; i < errorCorrectLength; i += 1) {
        a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0) );
      }
      return a;
    };

    _this.getLengthInBits = function(mode, type) {

      if (1 <= type && type < 10) {

        // 1 - 9

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 10;
        case QRMode.MODE_ALPHA_NUM : return 9;
        case QRMode.MODE_8BIT_BYTE : return 8;
        case QRMode.MODE_KANJI     : return 8;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 27) {

        // 10 - 26

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 12;
        case QRMode.MODE_ALPHA_NUM : return 11;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 10;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 41) {

        // 27 - 40

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 14;
        case QRMode.MODE_ALPHA_NUM : return 13;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 12;
        default :
          throw 'mode:' + mode;
        }

      } else {
        throw 'type:' + type;
      }
    };

    _this.getLostPoint = function(qrcode) {

      var moduleCount = qrcode.getModuleCount();

      var lostPoint = 0;

      // LEVEL1

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount; col += 1) {

          var sameCount = 0;
          var dark = qrcode.isDark(row, col);

          for (var r = -1; r <= 1; r += 1) {

            if (row + r < 0 || moduleCount <= row + r) {
              continue;
            }

            for (var c = -1; c <= 1; c += 1) {

              if (col + c < 0 || moduleCount <= col + c) {
                continue;
              }

              if (r == 0 && c == 0) {
                continue;
              }

              if (dark == qrcode.isDark(row + r, col + c) ) {
                sameCount += 1;
              }
            }
          }

          if (sameCount > 5) {
            lostPoint += (3 + sameCount - 5);
          }
        }
      };

      // LEVEL2

      for (var row = 0; row < moduleCount - 1; row += 1) {
        for (var col = 0; col < moduleCount - 1; col += 1) {
          var count = 0;
          if (qrcode.isDark(row, col) ) count += 1;
          if (qrcode.isDark(row + 1, col) ) count += 1;
          if (qrcode.isDark(row, col + 1) ) count += 1;
          if (qrcode.isDark(row + 1, col + 1) ) count += 1;
          if (count == 0 || count == 4) {
            lostPoint += 3;
          }
        }
      }

      // LEVEL3

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount - 6; col += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row, col + 1)
              &&  qrcode.isDark(row, col + 2)
              &&  qrcode.isDark(row, col + 3)
              &&  qrcode.isDark(row, col + 4)
              && !qrcode.isDark(row, col + 5)
              &&  qrcode.isDark(row, col + 6) ) {
            lostPoint += 40;
          }
        }
      }

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount - 6; row += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row + 1, col)
              &&  qrcode.isDark(row + 2, col)
              &&  qrcode.isDark(row + 3, col)
              &&  qrcode.isDark(row + 4, col)
              && !qrcode.isDark(row + 5, col)
              &&  qrcode.isDark(row + 6, col) ) {
            lostPoint += 40;
          }
        }
      }

      // LEVEL4

      var darkCount = 0;

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount; row += 1) {
          if (qrcode.isDark(row, col) ) {
            darkCount += 1;
          }
        }
      }

      var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
      lostPoint += ratio * 10;

      return lostPoint;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // QRMath
  //---------------------------------------------------------------------

  var QRMath = function() {

    var EXP_TABLE = new Array(256);
    var LOG_TABLE = new Array(256);

    // initialize tables
    for (var i = 0; i < 8; i += 1) {
      EXP_TABLE[i] = 1 << i;
    }
    for (var i = 8; i < 256; i += 1) {
      EXP_TABLE[i] = EXP_TABLE[i - 4]
        ^ EXP_TABLE[i - 5]
        ^ EXP_TABLE[i - 6]
        ^ EXP_TABLE[i - 8];
    }
    for (var i = 0; i < 255; i += 1) {
      LOG_TABLE[EXP_TABLE[i] ] = i;
    }

    var _this = {};

    _this.glog = function(n) {

      if (n < 1) {
        throw 'glog(' + n + ')';
      }

      return LOG_TABLE[n];
    };

    _this.gexp = function(n) {

      while (n < 0) {
        n += 255;
      }

      while (n >= 256) {
        n -= 255;
      }

      return EXP_TABLE[n];
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrPolynomial
  //---------------------------------------------------------------------

  function qrPolynomial(num, shift) {

    if (typeof num.length == 'undefined') {
      throw num.length + '/' + shift;
    }

    var _num = function() {
      var offset = 0;
      while (offset < num.length && num[offset] == 0) {
        offset += 1;
      }
      var _num = new Array(num.length - offset + shift);
      for (var i = 0; i < num.length - offset; i += 1) {
        _num[i] = num[i + offset];
      }
      return _num;
    }();

    var _this = {};

    _this.getAt = function(index) {
      return _num[index];
    };

    _this.getLength = function() {
      return _num.length;
    };

    _this.multiply = function(e) {

      var num = new Array(_this.getLength() + e.getLength() - 1);

      for (var i = 0; i < _this.getLength(); i += 1) {
        for (var j = 0; j < e.getLength(); j += 1) {
          num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i) ) + QRMath.glog(e.getAt(j) ) );
        }
      }

      return qrPolynomial(num, 0);
    };

    _this.mod = function(e) {

      if (_this.getLength() - e.getLength() < 0) {
        return _this;
      }

      var ratio = QRMath.glog(_this.getAt(0) ) - QRMath.glog(e.getAt(0) );

      var num = new Array(_this.getLength() );
      for (var i = 0; i < _this.getLength(); i += 1) {
        num[i] = _this.getAt(i);
      }

      for (var i = 0; i < e.getLength(); i += 1) {
        num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i) ) + ratio);
      }

      // recursive call
      return qrPolynomial(num, 0).mod(e);
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // QRRSBlock
  //---------------------------------------------------------------------

  var QRRSBlock = function() {

    var RS_BLOCK_TABLE = [

      // L
      // M
      // Q
      // H

      // 1
      [1, 26, 19],
      [1, 26, 16],
      [1, 26, 13],
      [1, 26, 9],

      // 2
      [1, 44, 34],
      [1, 44, 28],
      [1, 44, 22],
      [1, 44, 16],

      // 3
      [1, 70, 55],
      [1, 70, 44],
      [2, 35, 17],
      [2, 35, 13],

      // 4
      [1, 100, 80],
      [2, 50, 32],
      [2, 50, 24],
      [4, 25, 9],

      // 5
      [1, 134, 108],
      [2, 67, 43],
      [2, 33, 15, 2, 34, 16],
      [2, 33, 11, 2, 34, 12],

      // 6
      [2, 86, 68],
      [4, 43, 27],
      [4, 43, 19],
      [4, 43, 15],

      // 7
      [2, 98, 78],
      [4, 49, 31],
      [2, 32, 14, 4, 33, 15],
      [4, 39, 13, 1, 40, 14],

      // 8
      [2, 121, 97],
      [2, 60, 38, 2, 61, 39],
      [4, 40, 18, 2, 41, 19],
      [4, 40, 14, 2, 41, 15],

      // 9
      [2, 146, 116],
      [3, 58, 36, 2, 59, 37],
      [4, 36, 16, 4, 37, 17],
      [4, 36, 12, 4, 37, 13],

      // 10
      [2, 86, 68, 2, 87, 69],
      [4, 69, 43, 1, 70, 44],
      [6, 43, 19, 2, 44, 20],
      [6, 43, 15, 2, 44, 16],

      // 11
      [4, 101, 81],
      [1, 80, 50, 4, 81, 51],
      [4, 50, 22, 4, 51, 23],
      [3, 36, 12, 8, 37, 13],

      // 12
      [2, 116, 92, 2, 117, 93],
      [6, 58, 36, 2, 59, 37],
      [4, 46, 20, 6, 47, 21],
      [7, 42, 14, 4, 43, 15],

      // 13
      [4, 133, 107],
      [8, 59, 37, 1, 60, 38],
      [8, 44, 20, 4, 45, 21],
      [12, 33, 11, 4, 34, 12],

      // 14
      [3, 145, 115, 1, 146, 116],
      [4, 64, 40, 5, 65, 41],
      [11, 36, 16, 5, 37, 17],
      [11, 36, 12, 5, 37, 13],

      // 15
      [5, 109, 87, 1, 110, 88],
      [5, 65, 41, 5, 66, 42],
      [5, 54, 24, 7, 55, 25],
      [11, 36, 12, 7, 37, 13],

      // 16
      [5, 122, 98, 1, 123, 99],
      [7, 73, 45, 3, 74, 46],
      [15, 43, 19, 2, 44, 20],
      [3, 45, 15, 13, 46, 16],

      // 17
      [1, 135, 107, 5, 136, 108],
      [10, 74, 46, 1, 75, 47],
      [1, 50, 22, 15, 51, 23],
      [2, 42, 14, 17, 43, 15],

      // 18
      [5, 150, 120, 1, 151, 121],
      [9, 69, 43, 4, 70, 44],
      [17, 50, 22, 1, 51, 23],
      [2, 42, 14, 19, 43, 15],

      // 19
      [3, 141, 113, 4, 142, 114],
      [3, 70, 44, 11, 71, 45],
      [17, 47, 21, 4, 48, 22],
      [9, 39, 13, 16, 40, 14],

      // 20
      [3, 135, 107, 5, 136, 108],
      [3, 67, 41, 13, 68, 42],
      [15, 54, 24, 5, 55, 25],
      [15, 43, 15, 10, 44, 16],

      // 21
      [4, 144, 116, 4, 145, 117],
      [17, 68, 42],
      [17, 50, 22, 6, 51, 23],
      [19, 46, 16, 6, 47, 17],

      // 22
      [2, 139, 111, 7, 140, 112],
      [17, 74, 46],
      [7, 54, 24, 16, 55, 25],
      [34, 37, 13],

      // 23
      [4, 151, 121, 5, 152, 122],
      [4, 75, 47, 14, 76, 48],
      [11, 54, 24, 14, 55, 25],
      [16, 45, 15, 14, 46, 16],

      // 24
      [6, 147, 117, 4, 148, 118],
      [6, 73, 45, 14, 74, 46],
      [11, 54, 24, 16, 55, 25],
      [30, 46, 16, 2, 47, 17],

      // 25
      [8, 132, 106, 4, 133, 107],
      [8, 75, 47, 13, 76, 48],
      [7, 54, 24, 22, 55, 25],
      [22, 45, 15, 13, 46, 16],

      // 26
      [10, 142, 114, 2, 143, 115],
      [19, 74, 46, 4, 75, 47],
      [28, 50, 22, 6, 51, 23],
      [33, 46, 16, 4, 47, 17],

      // 27
      [8, 152, 122, 4, 153, 123],
      [22, 73, 45, 3, 74, 46],
      [8, 53, 23, 26, 54, 24],
      [12, 45, 15, 28, 46, 16],

      // 28
      [3, 147, 117, 10, 148, 118],
      [3, 73, 45, 23, 74, 46],
      [4, 54, 24, 31, 55, 25],
      [11, 45, 15, 31, 46, 16],

      // 29
      [7, 146, 116, 7, 147, 117],
      [21, 73, 45, 7, 74, 46],
      [1, 53, 23, 37, 54, 24],
      [19, 45, 15, 26, 46, 16],

      // 30
      [5, 145, 115, 10, 146, 116],
      [19, 75, 47, 10, 76, 48],
      [15, 54, 24, 25, 55, 25],
      [23, 45, 15, 25, 46, 16],

      // 31
      [13, 145, 115, 3, 146, 116],
      [2, 74, 46, 29, 75, 47],
      [42, 54, 24, 1, 55, 25],
      [23, 45, 15, 28, 46, 16],

      // 32
      [17, 145, 115],
      [10, 74, 46, 23, 75, 47],
      [10, 54, 24, 35, 55, 25],
      [19, 45, 15, 35, 46, 16],

      // 33
      [17, 145, 115, 1, 146, 116],
      [14, 74, 46, 21, 75, 47],
      [29, 54, 24, 19, 55, 25],
      [11, 45, 15, 46, 46, 16],

      // 34
      [13, 145, 115, 6, 146, 116],
      [14, 74, 46, 23, 75, 47],
      [44, 54, 24, 7, 55, 25],
      [59, 46, 16, 1, 47, 17],

      // 35
      [12, 151, 121, 7, 152, 122],
      [12, 75, 47, 26, 76, 48],
      [39, 54, 24, 14, 55, 25],
      [22, 45, 15, 41, 46, 16],

      // 36
      [6, 151, 121, 14, 152, 122],
      [6, 75, 47, 34, 76, 48],
      [46, 54, 24, 10, 55, 25],
      [2, 45, 15, 64, 46, 16],

      // 37
      [17, 152, 122, 4, 153, 123],
      [29, 74, 46, 14, 75, 47],
      [49, 54, 24, 10, 55, 25],
      [24, 45, 15, 46, 46, 16],

      // 38
      [4, 152, 122, 18, 153, 123],
      [13, 74, 46, 32, 75, 47],
      [48, 54, 24, 14, 55, 25],
      [42, 45, 15, 32, 46, 16],

      // 39
      [20, 147, 117, 4, 148, 118],
      [40, 75, 47, 7, 76, 48],
      [43, 54, 24, 22, 55, 25],
      [10, 45, 15, 67, 46, 16],

      // 40
      [19, 148, 118, 6, 149, 119],
      [18, 75, 47, 31, 76, 48],
      [34, 54, 24, 34, 55, 25],
      [20, 45, 15, 61, 46, 16]
    ];

    var qrRSBlock = function(totalCount, dataCount) {
      var _this = {};
      _this.totalCount = totalCount;
      _this.dataCount = dataCount;
      return _this;
    };

    var _this = {};

    var getRsBlockTable = function(typeNumber, errorCorrectionLevel) {

      switch(errorCorrectionLevel) {
      case QRErrorCorrectionLevel.L :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
      case QRErrorCorrectionLevel.M :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
      case QRErrorCorrectionLevel.Q :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
      case QRErrorCorrectionLevel.H :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
      default :
        return undefined;
      }
    };

    _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {

      var rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);

      if (typeof rsBlock == 'undefined') {
        throw 'bad rs block @ typeNumber:' + typeNumber +
            '/errorCorrectionLevel:' + errorCorrectionLevel;
      }

      var length = rsBlock.length / 3;

      var list = [];

      for (var i = 0; i < length; i += 1) {

        var count = rsBlock[i * 3 + 0];
        var totalCount = rsBlock[i * 3 + 1];
        var dataCount = rsBlock[i * 3 + 2];

        for (var j = 0; j < count; j += 1) {
          list.push(qrRSBlock(totalCount, dataCount) );
        }
      }

      return list;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrBitBuffer
  //---------------------------------------------------------------------

  var qrBitBuffer = function() {

    var _buffer = [];
    var _length = 0;

    var _this = {};

    _this.getBuffer = function() {
      return _buffer;
    };

    _this.getAt = function(index) {
      var bufIndex = Math.floor(index / 8);
      return ( (_buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
    };

    _this.put = function(num, length) {
      for (var i = 0; i < length; i += 1) {
        _this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
      }
    };

    _this.getLengthInBits = function() {
      return _length;
    };

    _this.putBit = function(bit) {

      var bufIndex = Math.floor(_length / 8);
      if (_buffer.length <= bufIndex) {
        _buffer.push(0);
      }

      if (bit) {
        _buffer[bufIndex] |= (0x80 >>> (_length % 8) );
      }

      _length += 1;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrNumber
  //---------------------------------------------------------------------

  var qrNumber = function(data) {

    var _mode = QRMode.MODE_NUMBER;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var data = _data;

      var i = 0;

      while (i + 2 < data.length) {
        buffer.put(strToNum(data.substring(i, i + 3) ), 10);
        i += 3;
      }

      if (i < data.length) {
        if (data.length - i == 1) {
          buffer.put(strToNum(data.substring(i, i + 1) ), 4);
        } else if (data.length - i == 2) {
          buffer.put(strToNum(data.substring(i, i + 2) ), 7);
        }
      }
    };

    var strToNum = function(s) {
      var num = 0;
      for (var i = 0; i < s.length; i += 1) {
        num = num * 10 + chatToNum(s.charAt(i) );
      }
      return num;
    };

    var chatToNum = function(c) {
      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      }
      throw 'illegal char :' + c;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrAlphaNum
  //---------------------------------------------------------------------

  var qrAlphaNum = function(data) {

    var _mode = QRMode.MODE_ALPHA_NUM;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var s = _data;

      var i = 0;

      while (i + 1 < s.length) {
        buffer.put(
          getCode(s.charAt(i) ) * 45 +
          getCode(s.charAt(i + 1) ), 11);
        i += 2;
      }

      if (i < s.length) {
        buffer.put(getCode(s.charAt(i) ), 6);
      }
    };

    var getCode = function(c) {

      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      } else if ('A' <= c && c <= 'Z') {
        return c.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
      } else {
        switch (c) {
        case ' ' : return 36;
        case '$' : return 37;
        case '%' : return 38;
        case '*' : return 39;
        case '+' : return 40;
        case '-' : return 41;
        case '.' : return 42;
        case '/' : return 43;
        case ':' : return 44;
        default :
          throw 'illegal char :' + c;
        }
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qr8BitByte
  //---------------------------------------------------------------------

  var qr8BitByte = function(data) {

    var _mode = QRMode.MODE_8BIT_BYTE;
    var _data = data;
    var _bytes = qrcode.stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _bytes.length;
    };

    _this.write = function(buffer) {
      for (var i = 0; i < _bytes.length; i += 1) {
        buffer.put(_bytes[i], 8);
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrKanji
  //---------------------------------------------------------------------

  var qrKanji = function(data) {

    var _mode = QRMode.MODE_KANJI;
    var _data = data;

    var stringToBytes = qrcode.stringToBytesFuncs['SJIS'];
    if (!stringToBytes) {
      throw 'sjis not supported.';
    }
    !function(c, code) {
      // self test for sjis support.
      var test = stringToBytes(c);
      if (test.length != 2 || ( (test[0] << 8) | test[1]) != code) {
        throw 'sjis not supported.';
      }
    }('\u53cb', 0x9746);

    var _bytes = stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return ~~(_bytes.length / 2);
    };

    _this.write = function(buffer) {

      var data = _bytes;

      var i = 0;

      while (i + 1 < data.length) {

        var c = ( (0xff & data[i]) << 8) | (0xff & data[i + 1]);

        if (0x8140 <= c && c <= 0x9FFC) {
          c -= 0x8140;
        } else if (0xE040 <= c && c <= 0xEBBF) {
          c -= 0xC140;
        } else {
          throw 'illegal char at ' + (i + 1) + '/' + c;
        }

        c = ( (c >>> 8) & 0xff) * 0xC0 + (c & 0xff);

        buffer.put(c, 13);

        i += 2;
      }

      if (i < data.length) {
        throw 'illegal char at ' + (i + 1);
      }
    };

    return _this;
  };

  //=====================================================================
  // GIF Support etc.
  //

  //---------------------------------------------------------------------
  // byteArrayOutputStream
  //---------------------------------------------------------------------

  var byteArrayOutputStream = function() {

    var _bytes = [];

    var _this = {};

    _this.writeByte = function(b) {
      _bytes.push(b & 0xff);
    };

    _this.writeShort = function(i) {
      _this.writeByte(i);
      _this.writeByte(i >>> 8);
    };

    _this.writeBytes = function(b, off, len) {
      off = off || 0;
      len = len || b.length;
      for (var i = 0; i < len; i += 1) {
        _this.writeByte(b[i + off]);
      }
    };

    _this.writeString = function(s) {
      for (var i = 0; i < s.length; i += 1) {
        _this.writeByte(s.charCodeAt(i) );
      }
    };

    _this.toByteArray = function() {
      return _bytes;
    };

    _this.toString = function() {
      var s = '';
      s += '[';
      for (var i = 0; i < _bytes.length; i += 1) {
        if (i > 0) {
          s += ',';
        }
        s += _bytes[i];
      }
      s += ']';
      return s;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64EncodeOutputStream
  //---------------------------------------------------------------------

  var base64EncodeOutputStream = function() {

    var _buffer = 0;
    var _buflen = 0;
    var _length = 0;
    var _base64 = '';

    var _this = {};

    var writeEncoded = function(b) {
      _base64 += String.fromCharCode(encode(b & 0x3f) );
    };

    var encode = function(n) {
      if (n < 0) {
        // error.
      } else if (n < 26) {
        return 0x41 + n;
      } else if (n < 52) {
        return 0x61 + (n - 26);
      } else if (n < 62) {
        return 0x30 + (n - 52);
      } else if (n == 62) {
        return 0x2b;
      } else if (n == 63) {
        return 0x2f;
      }
      throw 'n:' + n;
    };

    _this.writeByte = function(n) {

      _buffer = (_buffer << 8) | (n & 0xff);
      _buflen += 8;
      _length += 1;

      while (_buflen >= 6) {
        writeEncoded(_buffer >>> (_buflen - 6) );
        _buflen -= 6;
      }
    };

    _this.flush = function() {

      if (_buflen > 0) {
        writeEncoded(_buffer << (6 - _buflen) );
        _buffer = 0;
        _buflen = 0;
      }

      if (_length % 3 != 0) {
        // padding
        var padlen = 3 - _length % 3;
        for (var i = 0; i < padlen; i += 1) {
          _base64 += '=';
        }
      }
    };

    _this.toString = function() {
      return _base64;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64DecodeInputStream
  //---------------------------------------------------------------------

  var base64DecodeInputStream = function(str) {

    var _str = str;
    var _pos = 0;
    var _buffer = 0;
    var _buflen = 0;

    var _this = {};

    _this.read = function() {

      while (_buflen < 8) {

        if (_pos >= _str.length) {
          if (_buflen == 0) {
            return -1;
          }
          throw 'unexpected end of file./' + _buflen;
        }

        var c = _str.charAt(_pos);
        _pos += 1;

        if (c == '=') {
          _buflen = 0;
          return -1;
        } else if (c.match(/^\s$/) ) {
          // ignore if whitespace.
          continue;
        }

        _buffer = (_buffer << 6) | decode(c.charCodeAt(0) );
        _buflen += 6;
      }

      var n = (_buffer >>> (_buflen - 8) ) & 0xff;
      _buflen -= 8;
      return n;
    };

    var decode = function(c) {
      if (0x41 <= c && c <= 0x5a) {
        return c - 0x41;
      } else if (0x61 <= c && c <= 0x7a) {
        return c - 0x61 + 26;
      } else if (0x30 <= c && c <= 0x39) {
        return c - 0x30 + 52;
      } else if (c == 0x2b) {
        return 62;
      } else if (c == 0x2f) {
        return 63;
      } else {
        throw 'c:' + c;
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // gifImage (B/W)
  //---------------------------------------------------------------------

  var gifImage = function(width, height) {

    var _width = width;
    var _height = height;
    var _data = new Array(width * height);

    var _this = {};

    _this.setPixel = function(x, y, pixel) {
      _data[y * _width + x] = pixel;
    };

    _this.write = function(out) {

      //---------------------------------
      // GIF Signature

      out.writeString('GIF87a');

      //---------------------------------
      // Screen Descriptor

      out.writeShort(_width);
      out.writeShort(_height);

      out.writeByte(0x80); // 2bit
      out.writeByte(0);
      out.writeByte(0);

      //---------------------------------
      // Global Color Map

      // black
      out.writeByte(0x00);
      out.writeByte(0x00);
      out.writeByte(0x00);

      // white
      out.writeByte(0xff);
      out.writeByte(0xff);
      out.writeByte(0xff);

      //---------------------------------
      // Image Descriptor

      out.writeString(',');
      out.writeShort(0);
      out.writeShort(0);
      out.writeShort(_width);
      out.writeShort(_height);
      out.writeByte(0);

      //---------------------------------
      // Local Color Map

      //---------------------------------
      // Raster Data

      var lzwMinCodeSize = 2;
      var raster = getLZWRaster(lzwMinCodeSize);

      out.writeByte(lzwMinCodeSize);

      var offset = 0;

      while (raster.length - offset > 255) {
        out.writeByte(255);
        out.writeBytes(raster, offset, 255);
        offset += 255;
      }

      out.writeByte(raster.length - offset);
      out.writeBytes(raster, offset, raster.length - offset);
      out.writeByte(0x00);

      //---------------------------------
      // GIF Terminator
      out.writeString(';');
    };

    var bitOutputStream = function(out) {

      var _out = out;
      var _bitLength = 0;
      var _bitBuffer = 0;

      var _this = {};

      _this.write = function(data, length) {

        if ( (data >>> length) != 0) {
          throw 'length over';
        }

        while (_bitLength + length >= 8) {
          _out.writeByte(0xff & ( (data << _bitLength) | _bitBuffer) );
          length -= (8 - _bitLength);
          data >>>= (8 - _bitLength);
          _bitBuffer = 0;
          _bitLength = 0;
        }

        _bitBuffer = (data << _bitLength) | _bitBuffer;
        _bitLength = _bitLength + length;
      };

      _this.flush = function() {
        if (_bitLength > 0) {
          _out.writeByte(_bitBuffer);
        }
      };

      return _this;
    };

    var getLZWRaster = function(lzwMinCodeSize) {

      var clearCode = 1 << lzwMinCodeSize;
      var endCode = (1 << lzwMinCodeSize) + 1;
      var bitLength = lzwMinCodeSize + 1;

      // Setup LZWTable
      var table = lzwTable();

      for (var i = 0; i < clearCode; i += 1) {
        table.add(String.fromCharCode(i) );
      }
      table.add(String.fromCharCode(clearCode) );
      table.add(String.fromCharCode(endCode) );

      var byteOut = byteArrayOutputStream();
      var bitOut = bitOutputStream(byteOut);

      // clear code
      bitOut.write(clearCode, bitLength);

      var dataIndex = 0;

      var s = String.fromCharCode(_data[dataIndex]);
      dataIndex += 1;

      while (dataIndex < _data.length) {

        var c = String.fromCharCode(_data[dataIndex]);
        dataIndex += 1;

        if (table.contains(s + c) ) {

          s = s + c;

        } else {

          bitOut.write(table.indexOf(s), bitLength);

          if (table.size() < 0xfff) {

            if (table.size() == (1 << bitLength) ) {
              bitLength += 1;
            }

            table.add(s + c);
          }

          s = c;
        }
      }

      bitOut.write(table.indexOf(s), bitLength);

      // end code
      bitOut.write(endCode, bitLength);

      bitOut.flush();

      return byteOut.toByteArray();
    };

    var lzwTable = function() {

      var _map = {};
      var _size = 0;

      var _this = {};

      _this.add = function(key) {
        if (_this.contains(key) ) {
          throw 'dup key:' + key;
        }
        _map[key] = _size;
        _size += 1;
      };

      _this.size = function() {
        return _size;
      };

      _this.indexOf = function(key) {
        return _map[key];
      };

      _this.contains = function(key) {
        return typeof _map[key] != 'undefined';
      };

      return _this;
    };

    return _this;
  };

  var createDataURL = function(width, height, getPixel) {
    var gif = gifImage(width, height);
    for (var y = 0; y < height; y += 1) {
      for (var x = 0; x < width; x += 1) {
        gif.setPixel(x, y, getPixel(x, y) );
      }
    }

    var b = byteArrayOutputStream();
    gif.write(b);

    var base64 = base64EncodeOutputStream();
    var bytes = b.toByteArray();
    for (var i = 0; i < bytes.length; i += 1) {
      base64.writeByte(bytes[i]);
    }
    base64.flush();

    return 'data:image/gif;base64,' + base64;
  };

  //---------------------------------------------------------------------
  // returns qrcode function.

  return qrcode;
}();

// multibyte support
!function() {

  qrcode.stringToBytesFuncs['UTF-8'] = function(s) {
    // http://stackoverflow.com/questions/18729405/how-to-convert-utf8-string-to-byte-array
    function toUTF8Array(str) {
      var utf8 = [];
      for (var i=0; i < str.length; i++) {
        var charcode = str.charCodeAt(i);
        if (charcode < 0x80) utf8.push(charcode);
        else if (charcode < 0x800) {
          utf8.push(0xc0 | (charcode >> 6),
              0x80 | (charcode & 0x3f));
        }
        else if (charcode < 0xd800 || charcode >= 0xe000) {
          utf8.push(0xe0 | (charcode >> 12),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
        // surrogate pair
        else {
          i++;
          // UTF-16 encodes 0x10000-0x10FFFF by
          // subtracting 0x10000 and splitting the
          // 20 bits of 0x0-0xFFFFF into two halves
          charcode = 0x10000 + (((charcode & 0x3ff)<<10)
            | (str.charCodeAt(i) & 0x3ff));
          utf8.push(0xf0 | (charcode >>18),
              0x80 | ((charcode>>12) & 0x3f),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
      }
      return utf8;
    }
    return toUTF8Array(s);
  };

}();




(function () {
  "use strict";
  var VERSION = "0.2.0";
  // The page a phone opens from the desktop view's QR code. The codes travel after the "#", which is never sent to a server.
  var PICKUP_PAGE = "https://justin-m-schmidt.github.io/luxer-one-locker-codes-page-for-trmnl/";
  var KEY = "luxer-one-card-picked-v1";
  var KEEP_MS = 7 * 24 * 3600 * 1000;

  var STYLE = [
    ":host { display: block; height: var(--luxer-one-height, calc(100dvh - var(--header-height, 56px) - env(safe-area-inset-top, 0px))); min-height: 420px; }",
    ".wrap { --bg: #f5f3ee; --card: #ffffff; --ink: #16150f; --muted: #6b675c; --line: #dedacd; --accent: #16150f; --on-accent: #ffffff; --soft: #ebe8df;",
    "  --pad: clamp(12px, 4cqw, 28px); --qr: min(74cqw, 40cqh, 440px); --code: clamp(30px, min(12.5cqw, 7.5cqh), 88px);",
    "  container-type: size; height: 100%; background: var(--bg); color: var(--ink); border-radius: var(--luxer-one-radius, 0);",
    "  font: 16px/1.35 -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; touch-action: manipulation; overflow: hidden; }",
    ".wrap.dark { --bg: #16150f; --card: #22211a; --ink: #f2efe6; --muted: #a39f92; --line: #38362c; --accent: #f2efe6; --on-accent: #16150f; --soft: #2c2a21; }",
    "* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }",
    "button { font: inherit; color: inherit; cursor: pointer; }",
    "button:focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; }",
    ".app { height: 100%; display: grid; grid-template-rows: auto minmax(0, 1fr) auto auto; gap: clamp(6px, 1.6cqh, 16px);",
    "  padding: clamp(8px, 2cqh, 20px) var(--pad) calc(clamp(6px, 1.4cqh, 14px) + env(safe-area-inset-bottom, 0px)); max-width: 760px; margin: 0 auto; }",
    ".top { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 30px; }",
    "h1 { font-size: clamp(17px, 2.6cqh, 24px); line-height: 1.15; margin: 0; letter-spacing: -0.01em; white-space: nowrap; font-weight: 700; }",
    ".pos { display: flex; align-items: center; gap: 10px; color: var(--muted); font-size: 14px; white-space: nowrap; }",
    ".dots { display: flex; gap: 6px; }",
    ".dots i { width: 8px; height: 8px; border-radius: 50%; border: 1.5px solid var(--muted); }",
    ".dots i.on { background: var(--ink); border-color: var(--ink); }",
    ".dots i.picked { background: var(--muted); border-color: var(--muted); opacity: .45; }",
    ".stage { min-height: 0; background: var(--card); border: 1px solid var(--line); border-radius: clamp(16px, 3cqh, 26px);",
    "  padding: clamp(10px, 2.2cqh, 24px) clamp(12px, 4cqw, 28px); display: flex; flex-direction: column; align-items: center; justify-content: center;",
    "  gap: clamp(4px, 1.4cqh, 16px); position: relative; overflow: hidden; }",
    ".meta { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 4px 12px; max-width: 100%; }",
    ".where { font-weight: 600; font-size: clamp(16px, 2.6cqh, 24px); text-align: center; overflow-wrap: anywhere; }",
    ".where span { color: var(--muted); font-weight: 400; }",
    ".who { background: var(--accent); color: var(--on-accent); border-radius: 999px; padding: 2px 12px; font-size: clamp(13px, 2cqh, 17px); font-weight: 600; white-space: nowrap; }",
    ".code { border: 0; background: none; padding: 0; margin: 0; max-width: 100%; font: 700 var(--code)/1.05 ui-monospace, 'SF Mono', Menlo, Consolas, monospace;",
    "  letter-spacing: 0.08em; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; text-align: center; color: var(--ink); }",
    ".hint { color: var(--muted); font-size: 12.5px; line-height: 1; min-height: 13px; }",
    /* The QR sits on white in both themes so the locker scanner always reads dark-on-light. */
    ".qr { flex: none; width: var(--qr); height: var(--qr); background: #fff; border-radius: clamp(8px, 2cqw, 16px); padding: clamp(8px, 2.4cqw, 18px); }",
    ".qr svg { display: block; width: 100%; height: 100%; }",
    ".stamp { display: none; position: absolute; top: clamp(8px, 2cqh, 18px); right: clamp(10px, 3cqw, 20px); font-size: 13px; font-weight: 700;",
    "  border: 2px solid var(--muted); color: var(--muted); border-radius: 999px; padding: 2px 12px; }",
    ".stage.done .stamp { display: block; }",
    ".stage.done .code, .stage.done .where { color: var(--muted); opacity: .45; }",
    ".stage.done .code { text-decoration: line-through; text-decoration-thickness: 3px; }",
    ".stage.done .qr { opacity: .12; filter: grayscale(1); }",
    ".stage.done .who { opacity: .45; }",
    ".stage.done .hint { visibility: hidden; }",
    ".bar { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: clamp(6px, 2cqw, 14px); }",
    ".bar .back, .bar .next { min-width: clamp(58px, 19cqw, 170px); }",
    ".bar button { min-height: clamp(46px, 7cqh, 60px); border-radius: 16px; border: 1.5px solid var(--line); background: var(--card);",
    "  font-size: clamp(14.5px, 2.3cqh, 18px); font-weight: 600; padding: 0 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }",
    ".bar button:disabled { opacity: .32; cursor: default; }",
    ".bar .primary { background: var(--accent); color: var(--on-accent); border-color: var(--accent); }",
    ".bar .primary.undo { background: var(--card); color: var(--ink); border-color: var(--line); }",
    ".foot { display: flex; align-items: center; justify-content: center; gap: 6px; width: 100%; border: 0; background: none; padding: 2px 0;",
    "  color: var(--muted); font-size: clamp(11.5px, 1.7cqh, 13.5px); line-height: 1.2; text-align: center; }",
    ".foot svg { flex: none; width: 13px; height: 13px; }",
    ".foot u { text-decoration-color: var(--line); text-underline-offset: 3px; }",
    ".empty { text-align: center; max-width: 30ch; }",
    ".empty h2 { font-size: 20px; margin: 0 0 8px; }",
    ".empty p { color: var(--muted); margin: 0; }",
    ".app.none .bar, .app.none .pos { visibility: hidden; }",
    /* Phones on their side and other short, wide spaces: details left, QR right. */
    "@container (orientation: landscape) and (max-height: 520px) {",
    "  .wrap { --qr: min(34cqw, 58cqh); --code: clamp(28px, min(7.5cqw, 15cqh), 72px); }",
    "  .stage { display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-rows: auto auto auto; align-content: center; justify-items: center; column-gap: clamp(14px, 4cqw, 40px); }",
    "  .meta { grid-column: 1; grid-row: 1; } .code { grid-column: 1; grid-row: 2; } .hint { grid-column: 1; grid-row: 3; } .qr { grid-column: 2; grid-row: 1 / span 3; }",
    "  .app { gap: 6px; max-width: none; } h1 { font-size: 16px; }",
    "}",
    "@container (max-height: 430px) and (orientation: portrait) { .hint { display: none; } }",
    /* Wide spaces (a laptop or desktop): nobody carries those to the lockers, so show everything at a glance and hand the codes to a phone. */
    ".desk { display: none; }",
    "@container (min-width: 860px) and (min-height: 460px) {",
    "  .app { display: none; }",
    "  .desk { display: grid; grid-template-columns: minmax(280px, 340px) minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); gap: 18px 22px; height: 100%; max-width: 1180px; margin: 0 auto; padding: 26px 32px 22px; }",
    "}",
    ".dtop { grid-column: 1 / -1; display: flex; align-items: baseline; justify-content: space-between; gap: 16px; }",
    ".dtop h1 { font-size: 26px; }",
    ".dtop .foot { width: auto; font-size: 13.5px; padding: 0; }",
    ".panel { background: var(--card); border: 1px solid var(--line); border-radius: 22px; min-height: 0; }",
    ".side { display: flex; flex-direction: column; gap: 18px; min-height: 0; overflow: auto; }",
    ".sum { padding: 26px 22px; display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center; }",
    ".sum .big { display: flex; align-items: center; gap: 14px; }",
    ".sum .big svg { width: 84px; height: 84px; }",
    ".sum .num { font-size: 84px; line-height: 1; font-weight: 700; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; }",
    ".sum .lead { font-size: 18px; font-weight: 600; }",
    ".sum .sub { color: var(--muted); font-size: 14px; }",
    ".people { width: 100%; border-top: 1px solid var(--line); margin-top: 8px; padding-top: 12px; display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 8px 16px; align-items: center; font-size: 14.5px; text-align: left; }",
    ".people .h { color: var(--muted); font-size: 12px; text-transform: uppercase; letter-spacing: .06em; }",
    ".people .n { font-variant-numeric: tabular-nums; text-align: right; font-weight: 600; }",
    ".people .n.dim { color: var(--muted); font-weight: 400; }",
    ".people .warn { grid-column: 2 / -1; color: var(--muted); text-align: right; }",
    ".hand { padding: 18px 20px; display: flex; align-items: center; gap: 16px; }",
    ".hand .qr { width: 132px; height: 132px; padding: 8px; border-radius: 12px; border: 1px solid var(--line); }",
    ".hand b { display: block; font-size: 16px; margin-bottom: 4px; }",
    ".hand span { color: var(--muted); font-size: 13.5px; }",
    ".list { display: flex; flex-direction: column; overflow: hidden; }",
    ".list .head, .row { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr) 96px 170px; gap: 16px; align-items: center; padding: 0 24px; }",
    ".list .head { color: var(--muted); font-size: 12px; text-transform: uppercase; letter-spacing: .06em; padding-top: 16px; padding-bottom: 10px; border-bottom: 1px solid var(--line); }",
    ".list .head :last-child { text-align: center; }", ".row .who { justify-self: start; }", ".row .rcode { justify-self: stretch; }",
    ".rows { overflow: auto; min-height: 0; flex: 1; }",
    ".row { min-height: 72px; border-bottom: 1px solid var(--line); }",
    ".row:last-child { border-bottom: 0; }",
    ".row .rwhere { font-size: 18px; font-weight: 600; overflow-wrap: anywhere; }",
    ".row .rwhere span { color: var(--muted); font-weight: 400; }",
    ".row .rwhen { color: var(--muted); font-size: 14.5px; }",
    ".row .rwhen em { font-style: normal; border: 1px solid var(--line); border-radius: 999px; padding: 1px 8px; font-size: 12.5px; display: inline-block; white-space: nowrap; }",
    ".row .who { font-size: 13px; }",
    ".row .rcode { border: 0; background: var(--soft); border-radius: 12px; padding: 8px 14px; font: 700 22px/1.1 ui-monospace, 'SF Mono', Menlo, Consolas, monospace; letter-spacing: .08em; font-variant-numeric: tabular-nums; color: var(--ink); min-width: 150px; text-align: center; }",
    ".row .rcode.ok { font-family: inherit; font-size: 14px; font-weight: 600; letter-spacing: 0; line-height: 1.7; }",
    ".list .empty { margin: auto; padding: 24px; }",
    ".list .empty svg { width: 120px; height: 120px; margin-bottom: 10px; }",
    "@media (prefers-reduced-motion: no-preference) { .stage > * { transition: opacity .18s ease; } }"
  ].join("\n");

  var REFRESH_ICON = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9"/><path d="M13.6 2.2v2.6H11"/></svg>';

  var PACKAGE_ICON = '<svg viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M60 12 L104 34 L104 86 L60 108 L16 86 L16 34 Z"/><path d="M16 34 L60 56 L104 34"/><path d="M60 56 L60 108"/><path d="M38 23 L82 45 L82 62"/></svg>';
  var LOCKER_ICON = '<svg viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><rect x="40" y="12" width="68" height="88" rx="3"/><rect x="54" y="26" width="40" height="60" stroke-width="3"/><path d="M40 12 L54 26 M108 12 L94 26 M40 100 L54 86 M108 100 L94 86" stroke-width="3"/><path d="M40 12 L14 24 L14 112 L40 100 Z"/><circle cx="22" cy="68" r="2.5" fill="currentColor" stroke-width="3"/></svg>';

  // "40 min ago", then Yesterday, the weekday, a day count: the same wording as the TRMNL screen.
  function whenLabel(iso) {
    var t = Date.parse(iso || "");
    if (isNaN(t)) return "";
    var now = new Date(), then = new Date(t), age = now - t;
    var day = function (d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
    var days = Math.round((day(now) - day(then)) / 86400000);
    if (age >= 0 && (days <= 0 || age < 6 * 3600000)) {
      var q = Math.floor(age / 900000) * 15;
      if (q < 15) return "Just now";
      if (q < 60) return q + " min ago";
      var h = Math.floor(q / 60), m = q % 60;
      if (h < 3 && m) return h + " hr " + m + " min ago";
      return h === 1 ? "1 hour ago" : h + " hours ago";
    }
    if (days <= 0) return "Today";
    if (days === 1) return "Yesterday";
    if (days < 7) return then.toLocaleDateString([], { weekday: "long" });
    return days + " days ago";
  }

  // Link for the hand-off QR code: who~carrier~place~code per package after the "#", as the locker codes page reads it.
  function pickupUrl(items) {
    var part = function (v) { return encodeURIComponent(String(v || "").replace(/~/g, "-").slice(0, 40)); };
    var list = items.slice(0, 8).map(function (p) {
      var m = /^Locker (\S+)$/.exec(p.place);
      return [part(p.who), part(p.carrier), m ? "*" + part(m[1]) : part(p.place), part(p.code)].join("~");
    });
    return list.length ? PICKUP_PAGE + "#" + list.join(";") : "";
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function qrSvg(text, label) {
    var qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    var n = qr.getModuleCount();
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 " + n + " " + n);
    svg.setAttribute("shape-rendering", "crispEdges");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", label || "QR code for this access code");
    var d = "";
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qr.isDark(r, c)) d += "M" + c + " " + r + "h1v1h-1z";
    var path = document.createElementNS(ns, "path");
    path.setAttribute("d", d);
    path.setAttribute("fill", "#000");
    svg.appendChild(path);
    return svg;
  }

  class LuxerOnePackagesCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._config = {};
      this._items = [];
      this._problem = "";
      this._accounts = [];
      this._index = 0;
      this._picked = this._loadPicked();
      this._sig = null;
      this._built = false;
      this._refreshing = false;
    }

    static getStubConfig() { return {}; }
    setConfig(config) { this._config = config || {}; this._sig = null; if (this._hass) this.hass = this._hass; }
    getCardSize() { return 9; }
    getGridOptions() { return { columns: "full", rows: 9, min_rows: 7 }; }

    set hass(hass) {
      this._hass = hass;
      var found = this._collect(hass);
      var dark = !!(hass.themes && hass.themes.darkMode);
      var sig = JSON.stringify([found, dark]);
      if (sig === this._sig) return;
      this._sig = sig;
      var current = this._items[this._index];
      this._items = found.items;
      this._problem = found.problem;
      this._accounts = found.accounts;
      this._entities = found.entities;
      this._updated = found.updated;
      this._dark = dark;
      // Stay on the package that was showing; otherwise open on the first one not marked as picked up.
      var keep = current ? this._items.findIndex(function (p) { return p.id === current.id; }) : -1;
      if (keep >= 0) this._index = keep;
      else { var open = this._firstOpen(0); this._index = open < 0 ? 0 : open; }
      this._prunePicked();
      this._draw();
    }

    // Packages of every Luxer One account, newest first. Entities are found by themselves unless listed in the config.
    _collect(hass) {
      var listed = Array.isArray(this._config.entities) ? this._config.entities : null;
      var states = listed
        ? listed.map(function (id) { return hass.states[id]; }).filter(Boolean)
        : Object.keys(hass.states).filter(function (id) {
            return id.indexOf("sensor.") === 0 && hass.states[id].attributes.luxer_one === "packages";
          }).sort().map(function (id) { return hass.states[id]; });
      var multi = states.length > 1;
      var items = [], down = [], updated = "", accounts = [];
      states.forEach(function (s) {
        var a = s.attributes || {};
        // The lifetime "picked up" count lives in the sensor next to this one.
        var total = hass.states[s.entity_id.replace(/_packages$/, "_picked_up")];
        var picked = total && s.entity_id !== total.entity_id && /^\d+$/.test(total.state) ? Number(total.state) : null;
        var account = { name: String(a.account || a.friendly_name || s.entity_id), count: 0, picked: picked, more: !!(total && total.attributes && total.attributes.or_more), down: false };
        accounts.push(account);
        if (s.state === "unavailable" || s.state === "unknown") { account.down = true; down.push(account.name); return; }
        account.count = (Array.isArray(a.packages) ? a.packages : []).filter(function (p) { return p && p.access_code; }).length;
        if (s.last_updated > updated) updated = s.last_updated;
        (Array.isArray(a.packages) ? a.packages : []).forEach(function (p) {
          items.push({
            id: String(p.id), who: multi ? String(a.account || "") : "", carrier: p.carrier === "Package" ? "" : String(p.carrier || ""),
            place: String(p.where || ""), code: String(p.access_code || "").replace(/\s+/g, ""), delivered: p.delivered || "",
            perishable: !!p.perishable
          });
        });
      });
      items = items.filter(function (p) { return p.code; });
      items.sort(function (x, y) { return x.delivered < y.delivered ? 1 : x.delivered > y.delivered ? -1 : 0; });
      var problem = "";
      if (!states.length) problem = "setup";
      else if (down.length) problem = down.join(", ");
      return { items: items, problem: problem, accounts: accounts, updated: updated, entities: states.map(function (s) { return s.entity_id; }) };
    }

    _loadPicked() {
      try {
        var saved = JSON.parse(localStorage.getItem(KEY) || "{}"), out = {}, now = Date.now();
        Object.keys(saved || {}).forEach(function (id) { if (now - saved[id] < KEEP_MS) out[id] = saved[id]; });
        return out;
      } catch (e) { return {}; }
    }
    _savePicked() { try { localStorage.setItem(KEY, JSON.stringify(this._picked)); } catch (e) { /* marks then last until the page reloads */ } }
    // Marks belong to packages Luxer One still lists; once a package is gone, so is its mark.
    _prunePicked() {
      if (this._problem) return;
      var live = {}, changed = false, self = this;
      this._items.forEach(function (p) { live[p.id] = true; });
      Object.keys(this._picked).forEach(function (id) { if (!live[id]) { delete self._picked[id]; changed = true; } });
      if (changed) this._savePicked();
    }
    _firstOpen(from) {
      for (var k = 0; k < this._items.length; k++) {
        var i = (from + k) % this._items.length;
        if (!this._picked[this._items[i].id]) return i;
      }
      return -1;
    }
    _go(i) {
      if (i < 0 || i >= this._items.length || i === this._index) return;
      this._index = i;
      this._draw();
    }

    _build() {
      var self = this, root = this.shadowRoot;
      var style = document.createElement("style");
      style.textContent = STYLE;
      root.appendChild(style);
      this._wrap = el("div", "wrap");
      this._app = el("div", "app");
      var top = el("header", "top");
      top.appendChild(el("h1", "", this._config.title || "Locker codes"));
      var pos = el("div", "pos");
      this._count = el("span");
      this._dots = el("span", "dots");
      this._dots.setAttribute("aria-hidden", "true");
      pos.appendChild(this._count); pos.appendChild(this._dots);
      top.appendChild(pos);
      this._stage = el("main", "stage");
      this._stage.setAttribute("aria-live", "polite");
      var bar = el("nav", "bar");
      bar.setAttribute("aria-label", "Packages");
      this._back = el("button", "back", "Back"); this._back.type = "button"; this._back.setAttribute("aria-label", "Previous package");
      this._done = el("button", "primary", "Mark as picked up"); this._done.type = "button";
      this._next = el("button", "next", "Next"); this._next.type = "button"; this._next.setAttribute("aria-label", "Next package");
      bar.appendChild(this._back); bar.appendChild(this._done); bar.appendChild(this._next);
      this._foot = el("button", "foot"); this._foot.type = "button";
      this._foot.innerHTML = REFRESH_ICON;
      this._footText = el("span");
      this._foot.appendChild(this._footText);
      this._app.appendChild(top); this._app.appendChild(this._stage); this._app.appendChild(bar); this._app.appendChild(this._foot);
      this._wrap.appendChild(this._app);
      this._desk = el("div", "desk");
      var dtop = el("header", "dtop");
      dtop.appendChild(el("h1", "", this._config.title || "Locker codes"));
      this._dfoot = el("button", "foot"); this._dfoot.type = "button";
      this._dfoot.innerHTML = REFRESH_ICON;
      this._dfootText = el("span");
      this._dfoot.appendChild(this._dfootText);
      dtop.appendChild(this._dfoot);
      this._side = el("div", "side");
      this._list = el("section", "panel list");
      this._desk.appendChild(dtop); this._desk.appendChild(this._side); this._desk.appendChild(this._list);
      this._wrap.appendChild(this._desk);
      root.appendChild(this._wrap);
      this._dfoot.addEventListener("click", function () { self._refresh(); });

      this._back.addEventListener("click", function () { self._go(self._index - 1); });
      this._next.addEventListener("click", function () { self._go(self._index + 1); });
      this._done.addEventListener("click", function () {
        var p = self._items[self._index];
        if (!p) return;
        if (self._picked[p.id]) { delete self._picked[p.id]; self._savePicked(); self._draw(); return; }
        self._picked[p.id] = Date.now();
        self._savePicked();
        self._draw();
        var open = self._firstOpen(self._index + 1);
        if (open >= 0 && open !== self._index) setTimeout(function () { self._go(open); }, 420);
      });
      this._foot.addEventListener("click", function () { self._refresh(); });
      // Swipe left or right on the card to move between packages.
      var sx = null, sy = 0;
      this._stage.addEventListener("touchstart", function (e) { if (e.touches.length === 1) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; } }, { passive: true });
      this._stage.addEventListener("touchend", function (e) {
        if (sx === null) return;
        var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
        sx = null;
        if (Math.abs(dx) > 48 && Math.abs(dx) > 1.5 * Math.abs(dy)) self._go(self._index + (dx < 0 ? 1 : -1));
      }, { passive: true });
      this._built = true;
    }

    _refresh() {
      var self = this;
      if (!this._hass || this._refreshing || !this._entities || !this._entities.length) return;
      this._refreshing = true;
      this._footText.textContent = this._dfootText.textContent = "Checking Luxer One…";
      var finish = function () { self._refreshing = false; self._drawFoot(); };
      this._hass.callService("homeassistant", "update_entity", { entity_id: this._entities }).then(finish, finish);
    }

    _drawFoot() {
      var text = "Codes come from your Home Assistant.";
      if (this._updated) {
        var t = new Date(this._updated);
        if (!isNaN(t)) text = "Checked " + t.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) + " by your Home Assistant.";
      }
      var show = this._entities && this._entities.length ? "visible" : "hidden";
      [[this._foot, this._footText], [this._dfoot, this._dfootText]].forEach(function (pair) {
        pair[1].textContent = "";
        pair[1].appendChild(document.createTextNode(text + " "));
        pair[1].appendChild(el("u", "", "Check now"));
        pair[0].style.visibility = show;
      });
    }

    // Everything at a glance: totals per person, every package with its code, and a QR code that puts the codes on a phone.
    _drawDesk() {
      var items = this._items, accounts = this._accounts, side = this._side, list = this._list;
      side.textContent = "";
      list.textContent = "";
      var sum = el("section", "panel sum");
      var big = el("div", "big");
      var icon = el("span");
      icon.innerHTML = items.length ? PACKAGE_ICON : LOCKER_ICON;
      big.appendChild(icon);
      if (items.length) big.appendChild(el("span", "num", String(items.length)));
      sum.appendChild(big);
      if (this._problem === "setup") {
        sum.appendChild(el("div", "lead", "No Luxer One account yet"));
        sum.appendChild(el("div", "sub", "Add one under Settings, Devices & services, Luxer One."));
      } else {
        sum.appendChild(el("div", "lead", items.length ? (items.length === 1 ? "Package" : "Packages") + " to pick up" : "All picked up"));
        if (!items.length) sum.appendChild(el("div", "sub", "No packages waiting in your " + (accounts.length > 1 ? "lockers" : "locker")));
      }
      if (accounts.length) {
        var people = el("div", "people");
        people.appendChild(el("span", "h", accounts.length > 1 ? "Person" : "Account"));
        people.appendChild(el("span", "h n", "Waiting"));
        people.appendChild(el("span", "h n", "Picked up"));
        accounts.forEach(function (a) {
          people.appendChild(el("span", "", a.name));
          if (a.down) { people.appendChild(el("span", "warn", "Sign-in needed")); return; }
          people.appendChild(el("span", "n" + (a.count ? "" : " dim"), String(a.count)));
          people.appendChild(el("span", "n dim", a.picked === null ? "" : a.picked + (a.more ? "+" : "")));
        });
        sum.appendChild(people);
      }
      side.appendChild(sum);

      var url = pickupUrl(items);
      if (url) {
        var hand = el("section", "panel hand");
        var box = el("div", "qr");
        try { box.appendChild(qrSvg(url, "QR code that opens the codes on a phone")); hand.appendChild(box); } catch (err) { /* too long for a QR code: the list still shows every code */ }
        var words = el("div");
        words.appendChild(el("b", "", "Take the codes with you"));
        words.appendChild(el("span", "", "Scan with your phone. It opens each access code with the QR code the locker reads." + (items.length > 8 ? " The first 8 packages fit." : "")));
        hand.appendChild(words);
        if (box.firstChild) side.appendChild(hand);
      }

      if (!items.length) {
        var e = el("div", "empty");
        if (this._problem && this._problem !== "setup") {
          e.appendChild(el("h2", "", "Sign-in needed"));
          e.appendChild(el("p", "", "Home Assistant cannot read the packages of " + this._problem + ". Open Settings, Devices & services, Luxer One to sign in again."));
        } else if (this._problem !== "setup") {
          e.appendChild(el("h2", "", "Nothing to pick up"));
          e.appendChild(el("p", "", "New packages are listed here with their locker and access code as soon as Luxer One reports them."));
        }
        list.appendChild(e);
        return;
      }
      var multi = accounts.length > 1;
      var head = el("div", "head");
      ["Locker", "Delivered", multi ? "For" : "", "Access code"].forEach(function (t) { head.appendChild(el("span", "", t)); });
      list.appendChild(head);
      var rows = el("div", "rows");
      var canCopy = !!(navigator.clipboard && window.isSecureContext);
      items.forEach(function (p) {
        var row = el("div", "row");
        var where = el("div", "rwhere", p.place || p.carrier || "Package");
        if (p.place && p.carrier) { where.appendChild(document.createTextNode(" ")); where.appendChild(el("span", "", "· " + p.carrier)); }
        row.appendChild(where);
        var when = el("div", "rwhen", whenLabel(p.delivered));
        if (p.perishable) { when.appendChild(document.createTextNode(" ")); when.appendChild(el("em", "", "Perishable")); }
        row.appendChild(when);
        row.appendChild(p.who ? el("span", "who", p.who) : el("span"));
        var code = el("button", "rcode", p.code);
        code.type = "button";
        code.title = canCopy ? "Copy" : "";
        code.setAttribute("aria-label", "Access code " + p.code.split("").join(" ") + (canCopy ? ". Click to copy." : ""));
        code.addEventListener("click", function () {
          if (!canCopy) return;
          navigator.clipboard.writeText(p.code).then(function () {
            code.textContent = "Copied"; code.classList.add("ok");
            setTimeout(function () { code.textContent = p.code; code.classList.remove("ok"); }, 1200);
          }, function () {});
        });
        row.appendChild(code);
        rows.appendChild(row);
      });
      list.appendChild(rows);
    }

    _draw() {
      if (!this._built) this._build();
      if (this._config.height) this.style.setProperty("--luxer-one-height", String(this._config.height));
      this._wrap.classList.toggle("dark", !!this._dark);
      var stage = this._stage, items = this._items, picked = this._picked;
      stage.textContent = "";
      this._dots.textContent = "";
      this._drawFoot();
      this._drawDesk();
      if (!items.length) {
        this._app.classList.add("none");
        stage.classList.remove("done");
        var e = el("div", "empty");
        if (this._problem === "setup") {
          e.appendChild(el("h2", "", "No Luxer One account yet"));
          e.appendChild(el("p", "", "Add one in Home Assistant under Settings, Devices & services, Luxer One."));
        } else if (this._problem) {
          e.appendChild(el("h2", "", "Sign-in needed"));
          e.appendChild(el("p", "", "Home Assistant cannot read the packages of " + this._problem + ". Open Settings, Devices & services, Luxer One to sign in again."));
        } else {
          e.appendChild(el("h2", "", "All picked up"));
          e.appendChild(el("p", "", "No packages waiting in your " + (this._accounts.length > 1 ? "lockers" : "locker") + ". Access codes and locker QR codes show up here when one arrives."));
        }
        stage.appendChild(e);
        return;
      }
      this._app.classList.remove("none");
      if (this._index >= items.length) this._index = items.length - 1;
      var p = items[this._index], index = this._index;
      var isDone = !!picked[p.id];
      stage.classList.toggle("done", isDone);

      stage.appendChild(el("span", "stamp", "Picked up"));
      var meta = el("div", "meta");
      var where = el("div", "where", p.place || p.carrier || "Package");
      if (p.place && p.carrier) { where.appendChild(document.createTextNode(" ")); where.appendChild(el("span", "", "· " + p.carrier)); }
      meta.appendChild(where);
      if (p.who) meta.appendChild(el("span", "who", p.who));
      stage.appendChild(meta);

      var canCopy = !!(navigator.clipboard && window.isSecureContext);
      var code = el("button", "code", p.code);
      code.type = "button";
      code.setAttribute("aria-label", "Access code " + p.code.split("").join(" ") + (isDone ? ", picked up" : canCopy ? ". Tap to copy." : ""));
      var hint = el("span", "hint", canCopy ? "Tap the number to copy" : "");
      code.addEventListener("click", function () {
        if (!canCopy || picked[p.id]) return;
        navigator.clipboard.writeText(p.code).then(function () {
          hint.textContent = "Copied";
          setTimeout(function () { hint.textContent = "Tap the number to copy"; }, 1500);
        }, function () {});
      });
      stage.appendChild(code);
      stage.appendChild(hint);
      var box = el("div", "qr");
      try { box.appendChild(qrSvg(p.code)); stage.appendChild(box); } catch (err) { /* the number is still shown */ }

      var left = items.filter(function (x) { return !picked[x.id]; }).length;
      this._count.textContent = items.length === 1 ? (left ? "1 package" : "Picked up")
        : (index + 1) + " of " + items.length + (left ? "" : " · all picked up");
      var dots = this._dots;
      if (items.length > 1) items.forEach(function (x, i) {
        dots.appendChild(el("i", (i === index ? "on" : "") + (picked[x.id] ? " picked" : "")));
      });
      this._back.disabled = index === 0;
      this._next.disabled = index === items.length - 1;
      this._done.textContent = isDone ? "Undo" : "Mark as picked up";
      this._done.classList.toggle("undo", isDone);
    }
  }

  if (!customElements.get("luxer-one-packages-card")) {
    customElements.define("luxer-one-packages-card", LuxerOnePackagesCard);
    window.customCards = window.customCards || [];
    window.customCards.push({
      type: "luxer-one-packages-card",
      name: "Luxer One packages",
      description: "Access codes and locker QR codes for the packages waiting in your Luxer One lockers.",
      preview: false
    });
    console.info("%c LUXER-ONE-PACKAGES-CARD %c " + VERSION + " ", "background:#16150f;color:#fff", "background:#ebe8df;color:#16150f");
  }
})();
